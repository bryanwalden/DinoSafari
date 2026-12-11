"""Generate 8 cinema-style, group-specific pre-rendered MP3 dinosaur roars.

Usage:
    python scripts/generate-dino-roars.py

Outputs normalized 44.1 kHz stereo 192 kbps MP3 clips into
`public/audio/dino-safari/roars/`:
    - roar_apex.mp3
    - roar_raptor.mp3
    - roar_sauropod.mp3
    - roar_ceratopsian.mp3
    - roar_armored.mp3
    - roar_hadrosaur.mp3
    - roar_bizarre.mp3
    - roar_tiny.mp3
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "public" / "audio" / "dino-safari" / "roars"


def resolve_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    raise FileNotFoundError(
        "ffmpeg executable was not found on PATH. Install ffmpeg to encode MP3 roars."
    )


def soft_envelope(n: int, attack_s: float, release_s: float) -> np.ndarray:
    env = np.ones(n, dtype=np.float64)
    atk = min(n, max(1, int(attack_s * SR)))
    rel = min(n, max(1, int(release_s * SR)))
    env[:atk] *= np.sin(np.linspace(0.0, np.pi * 0.5, atk)) ** 2
    env[-rel:] *= np.sin(np.linspace(np.pi * 0.5, 0.0, rel)) ** 2
    return env


def smooth_curve(t: np.ndarray, keyframes: list[tuple[float, float]]) -> np.ndarray:
    times = np.array([k[0] for k in keyframes], dtype=np.float64)
    vals = np.array([k[1] for k in keyframes], dtype=np.float64)
    return np.interp(t, times, vals)


def fft_bandpass(x: np.ndarray, low_hz: float, high_hz: float, order: float = 2.0) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    spec = np.fft.rfft(x)
    # Smooth Butterworth-like squared magnitude response
    safe_f = np.maximum(freqs, 1.0)
    hp = 1.0 / (1.0 + (max(1.0, low_hz) / safe_f) ** (2.0 * order))
    lp = 1.0 / (1.0 + (safe_f / max(10.0, high_hz)) ** (2.0 * order))
    mask = hp * lp
    mask[0] = 0.0
    return np.fft.irfft(spec * mask, n=n)


def fft_lowpass(x: np.ndarray, cutoff_hz: float, order: float = 2.0) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    spec = np.fft.rfft(x)
    mask = 1.0 / (1.0 + (freqs / max(10.0, cutoff_hz)) ** (2.0 * order))
    return np.fft.irfft(spec * mask, n=n)


def fft_highpass(x: np.ndarray, cutoff_hz: float, order: float = 2.0) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    spec = np.fft.rfft(x)
    safe_f = np.maximum(freqs, 1.0)
    mask = 1.0 / (1.0 + (max(1.0, cutoff_hz) / safe_f) ** (2.0 * order))
    mask[0] = 0.0
    return np.fft.irfft(spec * mask, n=n)


def formant_resonance(x: np.ndarray, center_hz: float, q: float = 3.0) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    spec = np.fft.rfft(x)
    bw = max(25.0, center_hz / q)
    # Rounded resonance bell
    resp = 1.0 / (1.0 + ((freqs - center_hz) / bw) ** 2)
    resp[0] = 0.0
    return np.fft.irfft(spec * resp, n=n)


def harmonic_growl(
    freq_t: np.ndarray, harmonics: list[tuple[float, float]], phase_jitter: np.ndarray | None = None
) -> np.ndarray:
    """Bandlimited additive glottal stack driven by an instantaneous frequency curve."""
    phase = 2.0 * np.pi * np.cumsum(freq_t) / SR
    if phase_jitter is not None:
        phase = phase + phase_jitter
    out = np.zeros_like(freq_t)
    nyquist_guard = 0.45 * SR
    for mult, amp in harmonics:
        # Softly roll off partials near Nyquist to prevent aliasing
        mask = np.clip((nyquist_guard - freq_t * mult) / 1200.0, 0.0, 1.0)
        out += amp * mask * np.sin(mult * phase)
    return out


def pink_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    scale = 1.0 / np.sqrt(np.maximum(freqs, 18.0))
    scale[0] = 0.0
    pink = np.fft.irfft(np.fft.rfft(white) * scale, n=n)
    std = np.std(pink)
    return pink / std if std > 1e-9 else pink


def saturate(x: np.ndarray, drive: float = 2.2) -> np.ndarray:
    return np.tanh(drive * x) / np.tanh(drive)


def fft_convolve(sig: np.ndarray, ir: np.ndarray) -> np.ndarray:
    total = len(sig) + len(ir) - 1
    n_fft = 1 << (total - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(sig, n_fft) * np.fft.rfft(ir, n_fft), n=n_fft)
    return y[:total]


def stereo_jungle_reverb(
    mono: np.ndarray,
    seed: int,
    rt60_s: float = 0.72,
    wet: float = 0.34,
    pre_delay_s: float = 0.018,
    damping_hz: float = 2800.0,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    ir_len = int((rt60_s + 0.15) * SR)
    t_ir = np.arange(ir_len, dtype=np.float64) / SR
    decay = np.exp(-6.91 * t_ir / max(0.15, rt60_s))

    def make_channel_ir(pan_seed_offset: int) -> np.ndarray:
        ch_rng = np.random.default_rng(seed + pan_seed_offset)
        tail = ch_rng.standard_normal(ir_len) * decay
        tail = fft_lowpass(tail, damping_hz, order=1.5)
        tail = fft_highpass(tail, 75.0, order=1.0)
        tail[: int(pre_delay_s * SR)] = 0.0
        # Distinct L/R early canyon + canopy reflections
        for delay_ms, gain in [(22, 0.36), (39, 0.25), (61, 0.19), (92, 0.12)]:
            idx = int((delay_ms + ch_rng.uniform(-4.0, 4.0)) * 0.001 * SR)
            if 0 <= idx < ir_len:
                tail[idx] += gain * ch_rng.choice([-1.0, 1.0])
        norm = np.sqrt(np.sum(tail**2)) + 1e-9
        return tail / norm

    ir_l = make_channel_ir(101)
    ir_r = make_channel_ir(202)
    wet_l = fft_convolve(mono, ir_l)
    wet_r = fft_convolve(mono, ir_r)

    out_len = max(len(wet_l), len(mono) + int(0.32 * SR))
    dry_padded = np.zeros(out_len, dtype=np.float64)
    dry_padded[: len(mono)] = mono

    left = dry_padded * (1.0 - 0.35 * wet) + wet_l[:out_len] * wet * 1.45
    right = dry_padded * (1.0 - 0.35 * wet) + wet_r[:out_len] * wet * 1.45

    stereo = np.stack([left, right], axis=1)
    # Clean fade out at very end
    fade_out = min(out_len, int(0.08 * SR))
    stereo[-fade_out:, :] *= np.linspace(1.0, 0.0, fade_out)[:, None]
    stereo = fft_highpass_stereo(stereo, 26.0)
    peak = np.max(np.abs(stereo)) + 1e-9
    return stereo * (0.891 / peak)


def fft_highpass_stereo(stereo: np.ndarray, cutoff_hz: float) -> np.ndarray:
    return np.stack(
        [fft_highpass(stereo[:, 0], cutoff_hz), fft_highpass(stereo[:, 1], cutoff_hz)],
        axis=1,
    )


def synth_roar_apex() -> np.ndarray:
    """Large theropod sub-bass chest bellow + 28 Hz growl flutter + 3 formants."""
    rng = np.random.default_rng(1001)
    dur = 1.65
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    # Downward pitch contour 90 -> 42 Hz with initial surge
    pitch_curve = smooth_curve(
        t, [(0.0, 68.0), (0.14, 92.0), (0.48, 72.0), (1.05, 50.0), (dur, 40.0)]
    )
    pitch_wobble = fft_lowpass(rng.standard_normal(n), 22.0) * 3.8
    f0 = np.clip(pitch_curve + pitch_wobble, 34.0, 120.0)

    # 28 Hz organic vocal-fold flutter/growl (irregular AM + slight FM)
    flutter_f = 28.0 + fft_lowpass(rng.standard_normal(n), 8.0) * 3.2
    flutter_phase = 2.0 * np.pi * np.cumsum(flutter_f) / SR
    flutter_am = 0.62 + 0.38 * np.sin(flutter_phase) + 0.14 * np.sin(2.0 * flutter_phase)

    # Sub-bass chest bellow + rich glottal harmonic stack
    sub_bellow = harmonic_growl(f0, [(0.5, 0.55), (1.0, 1.0), (1.5, 0.35), (2.0, 0.62)])
    throat_stack = harmonic_growl(
        f0,
        [(k, 1.0 / (k**0.72)) for k in range(1, 22)],
        phase_jitter=0.45 * np.sin(flutter_phase),
    )

    # 3 throat/mouth formant bandpass resonances (180 Hz, 420 Hz, 950 Hz)
    breath = pink_noise(n, rng)
    f_source = throat_stack * flutter_am + 0.55 * fft_bandpass(breath, 120.0, 2200.0)
    f1 = formant_resonance(f_source, 180.0, q=2.8) * 1.15
    f2 = formant_resonance(f_source, 420.0, q=3.2) * 0.95
    f3 = formant_resonance(f_source, 950.0, q=3.5) * 0.58

    snarl_air = fft_bandpass(breath, 320.0, 2600.0) * flutter_am * 0.42
    raw = sub_bellow * 0.85 + f1 + f2 + f3 + snarl_air

    env = smooth_curve(
        t, [(0.0, 0.0), (0.07, 0.78), (0.22, 1.0), (0.85, 0.86), (1.35, 0.34), (dur, 0.0)]
    )
    driven = saturate(raw * env * 1.35, drive=2.6)
    # Restore clean chest sub weight post-saturation
    chest = fft_lowpass(sub_bellow * env, 110.0) * 0.52
    mono = (driven + chest) * soft_envelope(n, 0.025, 0.14)
    return stereo_jungle_reverb(mono, seed=101, rt60_s=0.78, wet=0.35, damping_hz=2600.0)


def synth_roar_raptor() -> np.ndarray:
    """Sharp aggressive screech-bark (950 -> 280 Hz) with raspy FM & snarling tail."""
    rng = np.random.default_rng(2002)
    dur = 0.98
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    f0 = smooth_curve(
        t, [(0.0, 740.0), (0.08, 960.0), (0.34, 620.0), (0.68, 370.0), (dur, 265.0)]
    )
    # Raspy FM & asymmetric snarl flutter
    fm_mod = 0.72 * np.sin(2.0 * np.pi * np.cumsum(np.full(n, 62.0) + 18.0 * np.sin(2.0 * np.pi * 7.0 * t)) / SR)
    screech = harmonic_growl(
        f0 + fft_lowpass(rng.standard_normal(n), 35.0) * 26.0,
        [(1.0, 1.0), (1.5, 0.35), (2.0, 0.78), (3.0, 0.52), (4.0, 0.32), (5.0, 0.18)],
        phase_jitter=fm_mod,
    )

    hiss = pink_noise(n, rng)
    throat = screech + 0.52 * fft_bandpass(hiss, 750.0, 3600.0)
    f_high = formant_resonance(throat, 920.0, q=3.0) * 1.1 + formant_resonance(throat, 1850.0, q=3.2) * 0.75
    snap_tail = fft_bandpass(hiss, 400.0, 2400.0) * (0.6 + 0.4 * np.sin(2.0 * np.pi * 38.0 * t)) * 0.45

    env = smooth_curve(
        t, [(0.0, 0.0), (0.025, 1.0), (0.28, 0.85), (0.55, 0.62), (0.76, 0.52), (dur, 0.0)]
    )
    mono = saturate((f_high + screech * 0.45 + snap_tail) * env, drive=2.4) * soft_envelope(n, 0.01, 0.08)
    return stereo_jungle_reverb(mono, seed=202, rt60_s=0.48, wet=0.28, damping_hz=4200.0)


def synth_roar_sauropod() -> np.ndarray:
    """Deep whale-like infrasound foghorn moan (30-65 Hz) with warm resonance."""
    rng = np.random.default_rng(3003)
    dur = 1.95
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    f0 = smooth_curve(
        t, [(0.0, 34.0), (0.35, 58.0), (0.95, 64.0), (1.55, 46.0), (dur, 32.0)]
    )
    wobble = fft_lowpass(rng.standard_normal(n), 4.5) * 1.6
    f0 = np.clip(f0 + wobble, 28.0, 78.0)

    # Warm harmonic foghorn stack (fundamental + 2nd/3rd/4th softly filtered)
    horn = harmonic_growl(
        f0,
        [(1.0, 1.0), (2.0, 0.72), (3.0, 0.42), (4.0, 0.24), (5.0, 0.12), (6.0, 0.06)],
        phase_jitter=0.12 * np.sin(2.0 * np.pi * 11.0 * t),
    )
    chest_res = formant_resonance(horn, 115.0, q=2.2) * 0.8 + formant_resonance(horn, 230.0, q=2.6) * 0.48
    air = fft_bandpass(pink_noise(n, rng), 70.0, 420.0) * 0.22

    env = smooth_curve(
        t, [(0.0, 0.0), (0.38, 0.72), (0.88, 1.0), (1.45, 0.74), (dur, 0.0)]
    )
    mono = saturate((horn * 0.78 + chest_res + air) * env, drive=1.65)
    mono = fft_lowpass(mono, 720.0, order=1.6) * soft_envelope(n, 0.08, 0.22)
    return stereo_jungle_reverb(mono, seed=303, rt60_s=0.95, wet=0.40, damping_hz=1600.0)


def synth_roar_ceratopsian() -> np.ndarray:
    """Rhino/bison guttural snort-bellow (65-130 Hz) + explosive nasal puff transient."""
    rng = np.random.default_rng(4004)
    dur = 1.25
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    # Explosive nasal puff transient at the start
    puff_env = smooth_curve(t, [(0.0, 0.0), (0.02, 1.0), (0.11, 0.55), (0.24, 0.05), (dur, 0.0)])
    noise = pink_noise(n, rng)
    nasal_puff = (
        fft_bandpass(noise, 180.0, 1800.0) * puff_env * (0.75 + 0.35 * np.sin(2.0 * np.pi * 45.0 * t)) * 1.4
    )

    # Heavy guttural bellow starting slightly behind the puff
    f0 = smooth_curve(
        t, [(0.0, 118.0), (0.16, 128.0), (0.48, 96.0), (0.95, 72.0), (dur, 64.0)]
    )
    rasp = 0.6 + 0.4 * np.sin(2.0 * np.pi * 33.0 * t + fft_lowpass(rng.standard_normal(n), 12.0))
    bellow = harmonic_growl(
        f0 + fft_lowpass(rng.standard_normal(n), 18.0) * 3.0,
        [(0.5, 0.32), (1.0, 1.0), (2.0, 0.68), (3.0, 0.45), (4.0, 0.28), (5.0, 0.16)],
        phase_jitter=0.32 * np.sin(2.0 * np.pi * 33.0 * t),
    )
    bellow_formants = (
        formant_resonance(bellow * rasp, 210.0, q=2.8) * 1.05
        + formant_resonance(bellow * rasp, 510.0, q=3.0) * 0.72
    )
    bellow_env = smooth_curve(
        t, [(0.0, 0.0), (0.09, 0.45), (0.24, 1.0), (0.78, 0.72), (dur, 0.0)]
    )

    mono = saturate(nasal_puff + (bellow * 0.58 + bellow_formants) * bellow_env, drive=2.25)
    mono *= soft_envelope(n, 0.015, 0.12)
    return stereo_jungle_reverb(mono, seed=404, rt60_s=0.58, wet=0.30, damping_hz=2600.0)


def synth_roar_armored() -> np.ndarray:
    """Low gravelly tortoise/alligator hiss-grunt (55-110 Hz) + rough breathy rasp."""
    rng = np.random.default_rng(5005)
    dur = 1.15
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    f0 = smooth_curve(t, [(0.0, 88.0), (0.14, 108.0), (0.55, 76.0), (dur, 55.0)])
    # Coarse croaky vocal-cord pulse flutter (~24 Hz)
    croak = 0.52 + 0.48 * np.sin(2.0 * np.pi * 24.0 * t + 0.6 * np.sin(2.0 * np.pi * 9.0 * t))
    grunt = harmonic_growl(
        f0 + fft_lowpass(rng.standard_normal(n), 16.0) * 2.5,
        [(1.0, 1.0), (2.0, 0.76), (3.0, 0.54), (4.0, 0.34), (5.0, 0.20)],
        phase_jitter=0.4 * croak,
    )
    grunt_body = formant_resonance(grunt * croak, 165.0, q=2.6) + formant_resonance(grunt * croak, 390.0, q=2.8) * 0.72

    # Rough breathy alligator hiss across mid-high band
    noise = pink_noise(n, rng)
    hiss_env = smooth_curve(t, [(0.0, 0.0), (0.07, 0.85), (0.48, 0.95), (0.95, 0.45), (dur, 0.0)])
    hiss_layer = fft_bandpass(noise, 780.0, 3200.0) * (0.72 + 0.28 * croak) * hiss_env * 0.78

    grunt_env = smooth_curve(t, [(0.0, 0.0), (0.06, 1.0), (0.52, 0.72), (dur, 0.0)])
    mono = saturate((grunt * 0.55 + grunt_body) * grunt_env + hiss_layer, drive=2.1) * soft_envelope(n, 0.02, 0.12)
    return stereo_jungle_reverb(mono, seed=505, rt60_s=0.52, wet=0.28, damping_hz=3100.0)


def synth_roar_hadrosaur() -> np.ndarray:
    """Resonant brassy trombone/didgeridoo crest trumpet (140-320 Hz + tube formants)."""
    rng = np.random.default_rng(6006)
    dur = 1.45
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    f0 = smooth_curve(
        t, [(0.0, 146.0), (0.22, 245.0), (0.52, 312.0), (0.98, 225.0), (dur, 152.0)]
    )
    vibrato = 4.2 * np.sin(2.0 * np.pi * 5.8 * t) * smooth_curve(t, [(0.0, 0.0), (0.35, 1.0), (dur, 0.4)])
    brass = harmonic_growl(
        f0 + vibrato,
        [(k, 1.0 / (k**0.82)) for k in range(1, 14)],
        phase_jitter=0.08 * np.sin(2.0 * np.pi * 22.0 * t),
    )

    # Long curved hollow crest resonance
    tube = (
        formant_resonance(brass, 320.0, q=4.2) * 1.1
        + formant_resonance(brass, 670.0, q=4.5) * 0.85
        + formant_resonance(brass, 1220.0, q=4.0) * 0.42
    )
    air_reed = fft_bandpass(pink_noise(n, rng), 260.0, 1100.0) * 0.14

    env = smooth_curve(
        t, [(0.0, 0.0), (0.14, 0.84), (0.45, 1.0), (1.02, 0.78), (dur, 0.0)]
    )
    mono = saturate((brass * 0.42 + tube + air_reed) * env, drive=1.75) * soft_envelope(n, 0.04, 0.14)
    return stereo_jungle_reverb(mono, seed=606, rt60_s=0.74, wet=0.36, damping_hz=3200.0)


def synth_roar_bizarre() -> np.ndarray:
    """Cassowary-style booming drum-thump paired with a resonant avian squawk/call."""
    rng = np.random.default_rng(7007)
    dur = 1.15
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    # Low cassowary chest boom thumps at 0.03s and 0.18s
    boom_f = smooth_curve(t, [(0.0, 92.0), (0.12, 42.0), (0.24, 78.0), (0.42, 38.0), (dur, 34.0)])
    boom_env = smooth_curve(
        t, [(0.0, 0.0), (0.025, 1.0), (0.15, 0.35), (0.19, 0.92), (0.46, 0.25), (dur, 0.0)]
    )
    boom = harmonic_growl(boom_f, [(1.0, 1.0), (2.0, 0.42), (3.0, 0.15)]) * boom_env * 0.95

    # Resonant avian reed-squawk arriving on top
    call_f = smooth_curve(
        t, [(0.0, 380.0), (0.28, 410.0), (0.42, 740.0), (0.68, 520.0), (0.92, 620.0), (dur, 360.0)]
    )
    call_stack = harmonic_growl(
        call_f + fft_lowpass(rng.standard_normal(n), 28.0) * 14.0,
        [(1.0, 1.0), (2.0, 0.85), (3.0, 0.6), (4.0, 0.35), (5.0, 0.18)],
        phase_jitter=0.35 * np.sin(2.0 * np.pi * 42.0 * t),
    )
    call_formants = (
        formant_resonance(call_stack, 690.0, q=3.4)
        + formant_resonance(call_stack, 1450.0, q=3.5) * 0.7
    )
    call_env = smooth_curve(
        t, [(0.0, 0.0), (0.20, 0.0), (0.31, 0.95), (0.62, 0.72), (0.88, 0.85), (dur, 0.0)]
    )
    squawk_air = fft_bandpass(pink_noise(n, rng), 500.0, 2600.0) * call_env * 0.26

    mono = saturate(boom + (call_stack * 0.3 + call_formants) * call_env + squawk_air, drive=2.0)
    mono *= soft_envelope(n, 0.015, 0.11)
    return stereo_jungle_reverb(mono, seed=707, rt60_s=0.62, wet=0.32, damping_hz=3500.0)


def synth_roar_tiny() -> np.ndarray:
    """High energetic chirp-squeak chatter burst (600-1600 Hz) with rapid pitch trills."""
    rng = np.random.default_rng(8008)
    dur = 0.78
    n = int(dur * SR)
    t = np.linspace(0.0, dur, n, endpoint=False)

    # 3 crisp energetic syllables + rapid pitch trill
    syllables = (
        np.exp(-((t - 0.11) / 0.075) ** 2) * 0.95
        + np.exp(-((t - 0.31) / 0.085) ** 2) * 1.0
        + np.exp(-((t - 0.54) / 0.11) ** 2) * 0.88
    )
    f0 = smooth_curve(
        t,
        [
            (0.0, 720.0),
            (0.11, 1380.0),
            (0.21, 790.0),
            (0.32, 1520.0),
            (0.43, 840.0),
            (0.56, 1260.0),
            (dur, 640.0),
        ],
    )
    trill = 110.0 * np.sin(2.0 * np.pi * 44.0 * t)
    chirp = harmonic_growl(
        np.clip(f0 + trill, 520.0, 1900.0),
        [(1.0, 1.0), (2.0, 0.45), (3.0, 0.22)],
    )
    chirp_body = formant_resonance(chirp, 1180.0, q=2.8) + formant_resonance(chirp, 2150.0, q=3.0) * 0.52
    air_tweet = fft_bandpass(pink_noise(n, rng), 1100.0, 4200.0) * 0.18

    mono = saturate((chirp * 0.58 + chirp_body + air_tweet) * syllables, drive=1.5)
    mono *= soft_envelope(n, 0.012, 0.06)
    return stereo_jungle_reverb(mono, seed=808, rt60_s=0.38, wet=0.26, damping_hz=4800.0)


def save_mp3(ffmpeg_bin: str, stereo: np.ndarray, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(stereo * 32767.0, -32767.0, 32767.0).astype("<i2")

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = Path(tmp.name)

    try:
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())

        res = subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-v",
                "error",
                "-i",
                str(wav_path),
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "192k",
                "-ar",
                str(SR),
                str(out_path),
            ],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg failed for {out_path.name}: {res.stderr.strip()}")
    finally:
        if wav_path.exists():
            os.unlink(wav_path)


def main() -> int:
    ffmpeg_bin = resolve_ffmpeg()
    specs = [
        ("roar_apex.mp3", synth_roar_apex),
        ("roar_raptor.mp3", synth_roar_raptor),
        ("roar_sauropod.mp3", synth_roar_sauropod),
        ("roar_ceratopsian.mp3", synth_roar_ceratopsian),
        ("roar_armored.mp3", synth_roar_armored),
        ("roar_hadrosaur.mp3", synth_roar_hadrosaur),
        ("roar_bizarre.mp3", synth_roar_bizarre),
        ("roar_tiny.mp3", synth_roar_tiny),
    ]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Generating {len(specs)} cinema-style MP3 roars into {OUT_DIR} ...")
    for filename, fn in specs:
        stereo = fn()
        target = OUT_DIR / filename
        save_mp3(ffmpeg_bin, stereo, target)
        size = target.stat().st_size
        dur_s = len(stereo) / SR
        print(f"  [ok] {filename:<20} {dur_s:.2f}s  {size / 1024:.1f} KB")

    print("All 8 dinosaur roar MP3s generated successfully.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
