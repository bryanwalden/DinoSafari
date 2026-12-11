import type { Dinosaur } from '../data/dinosaurs';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientTimer: number | null = null;
  private ambientRunning = false;
  private danceTimer: number | null = null;
  private danceStep = 0;
  private muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : 0.9;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopDanceGroove();
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.9, now, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Gentle pink/brownish noise contour
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 3.2;
    }
    return buffer;
  }

  public startAmbient(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ambientRunning) return;
    this.ambientRunning = true;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.7;

    // Slow wind swell LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.setValueAtTime(0.001, now);
    this.ambientGain.gain.linearRampToValueAtTime(0.11, now + 1.2);

    src.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    src.start(now);

    const scheduleChirp = () => {
      if (!this.ambientRunning) return;
      if (!this.muted) {
        if (Math.random() < 0.7) {
          this.playDistantBird();
        } else {
          this.playInsectShimmer();
        }
      }
      const nextMs = 2600 + Math.random() * 3800;
      this.ambientTimer = window.setTimeout(scheduleChirp, nextMs);
    };

    this.ambientTimer = window.setTimeout(scheduleChirp, 1400);
  }

  public stopAmbient(): void {
    this.ambientRunning = false;
    this.stopDanceGroove();
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.15);
    }
  }

  private playDistantBird(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = 1650 + Math.random() * 650;

    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (i === 0 ? 1.32 : 1.18), t + 0.08);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, t + 0.12);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.04, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  private playInsectShimmer(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(3600 + Math.random() * 600, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.014, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playFootstep(stepIndex: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;

    // Leafy trail crunch
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = stepIndex % 2 === 0 ? 920 : 1080;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.9, 0.12);

    // Soft earthy thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(stepIndex % 2 === 0 ? 86 : 78, now);
    thud.frequency.exponentialRampToValueAtTime(40, now + 0.09);

    thudGain.gain.setValueAtTime(0.1, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.11);
  }

  public playRustleAlert(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Shake bush sound
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.18;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 + i * 260, t);
      filter.Q.value = 0.9;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 0.8, 0.24);
    }

    // Low gentle anticipation thump
    const thump = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(118, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.35);

    tGain.gain.setValueAtTime(0.26, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    thump.connect(tGain);
    tGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.4);
  }

  public playCorrect(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Celebratory marimba-like major arpeggio (C5, E5, G5, C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.095;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

      const og = this.ctx.createGain();
      og.gain.value = 0.25;

      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(this.masterGain);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.5);
      overtone.stop(t + 0.5);
    });
  }

  public playWrong(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Gentle, encouraging, non-punishing wooden bounce (E4 -> C4 -> D4)
    const notes = [329.63, 261.63, 293.66];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playTap(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.05);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playClueChime(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playNewDiscoveryFanfare(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.16 + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.62);
    });
  }

  public playDinoCall(dino: Dinosaur): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const scale = dino.visualConfig.scale;

    // 1. Crested Hadrosaurs: warm hollow-crest brassy trombone/trumpet honk
    if (
      dino.group === 'hadrosaur' &&
      (dino.visualConfig.headFeature === 'para_trombone' ||
        dino.visualConfig.headFeature === 'corytho_helmet' ||
        dino.visualConfig.headFeature === 'lambeo_hatchet')
    ) {
      const base =
        dino.visualConfig.headFeature === 'para_trombone'
          ? 165
          : dino.visualConfig.headFeature === 'corytho_helmet'
          ? 210
          : 235;
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.18, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(base * 0.86, now + 0.56);

      harm.type = 'triangle';
      harm.frequency.setValueAtTime(base * 2, now);
      harm.frequency.exponentialRampToValueAtTime(base * 2.28, now + 0.16);
      harm.frequency.exponentialRampToValueAtTime(base * 1.72, now + 0.56);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720, now);
      filter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      const hGain = this.ctx.createGain();
      hGain.gain.value = 0.45;
      osc.connect(filter);
      harm.connect(hGain);
      hGain.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      harm.start(now);
      osc.stop(now + 0.64);
      harm.stop(now + 0.64);
      return;
    }

    // 2. Carnivores: deep roar for big hunters, snappy chirp-bark for tiny raptors
    if (dino.group === 'carnivore') {
      if (scale < 0.78) {
        // Quick raptor chirp-bark
        for (let i = 0; i < 2; i++) {
          const t = now + i * 0.13;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(520 + i * 90, t);
          osc.frequency.exponentialRampToValueAtTime(860, t + 0.05);
          osc.frequency.exponentialRampToValueAtTime(420, t + 0.11);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.16, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.13);
        }
        return;
      }

      // Friendly deep growl/roar
      const base = Math.max(68, 155 - scale * 65);
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base * 1.2, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.55);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + 0.55);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.19, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.6);

      if (this.noiseBuffer) {
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = this.noiseBuffer;
        const nf = this.ctx.createBiquadFilter();
        nf.type = 'bandpass';
        nf.frequency.value = 380;
        nf.Q.value = 1.1;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.14, now + 0.08);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.54);
        nSrc.connect(nf);
        nf.connect(ng);
        ng.connect(this.masterGain);
        nSrc.start(now, 0.1, 0.56);
      }
      return;
    }

    // 3. Sauropods: deep gentle melodic whale-like hum
    if (dino.group === 'sauropod') {
      const base = Math.max(82, 145 - scale * 40);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.linearRampToValueAtTime(base * 1.24, now + 0.25);
      osc.frequency.exponentialRampToValueAtTime(base * 0.84, now + 0.72);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.2, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.78);
      return;
    }

    // 4. Bizarre / Feathered: playful rapid bird-like trill
    if (dino.group === 'bizarre') {
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.09;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640 + i * 110, t);
        osc.frequency.exponentialRampToValueAtTime(980 + i * 70, t + 0.06);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.09);
      }
      return;
    }

    // 5. Ceratopsians, Armored, and non-crested Hadrosaurs: friendly gruff herbivore snort-bellow
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.34);
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  /**
   * Procedural snack munch + happy chime for the Interactive Stage "Feed" action.
   */
  public playFeedSound(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 3 crisp crunch bursts
    if (this.noiseBuffer) {
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.14;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150 + i * 180, t);
        filter.Q.value = 1.8;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.24, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start(t, (i * 0.25) % 1.2, 0.11);
      }
    }

    // Happy marimba gulp chime following the munches
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.38 + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /**
   * Procedural full dinosaur roar/rumble for the Interactive Stage "Roar" action.
   */
  public playRoarSound(dino?: Dinosaur): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const scale = dino?.visualConfig.scale ?? 1.0;

    // Larger species get deeper resonant roars; smaller ones get sharper barks/chirps
    const baseFreq =
      dino?.group === 'sauropod'
        ? Math.max(58, 92 - scale * 16)
        : dino?.group === 'bizarre' && scale < 0.85
          ? 240
          : Math.max(76, 175 - scale * 55);

    // 1. Chest sub-rumble + sawtooth growl sweep
    const growlOsc = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const roarFilter = this.ctx.createBiquadFilter();
    const growlGain = this.ctx.createGain();

    growlOsc.type = 'sawtooth';
    growlOsc.frequency.setValueAtTime(baseFreq * 1.18, now);
    growlOsc.frequency.linearRampToValueAtTime(baseFreq * 1.48, now + 0.14);
    growlOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.56, now + 0.92);

    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(baseFreq * 0.55, now);
    subOsc.frequency.exponentialRampToValueAtTime(Math.max(38, baseFreq * 0.36), now + 0.9);

    roarFilter.type = 'lowpass';
    roarFilter.frequency.setValueAtTime(340, now);
    roarFilter.frequency.linearRampToValueAtTime(860, now + 0.18);
    roarFilter.frequency.exponentialRampToValueAtTime(190, now + 0.94);
    roarFilter.Q.value = 3.2;

    growlGain.gain.setValueAtTime(0.0001, now);
    growlGain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    growlGain.gain.setValueAtTime(0.28, now + 0.38);
    growlGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    growlOsc.connect(roarFilter);
    subOsc.connect(roarFilter);
    roarFilter.connect(growlGain);
    growlGain.connect(this.masterGain);

    growlOsc.start(now);
    subOsc.start(now);
    growlOsc.stop(now + 0.98);
    subOsc.stop(now + 0.98);

    // 2. Breath / wind roar noise burst
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;

      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(520, now);
      nf.frequency.linearRampToValueAtTime(920, now + 0.22);
      nf.frequency.exponentialRampToValueAtTime(310, now + 0.9);
      nf.Q.value = 1.1;

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.22, now + 0.1);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      nSrc.connect(nf);
      nf.connect(ng);
      ng.connect(this.masterGain);
      nSrc.start(now, 0.05, 0.94);
    }
  }

  /**
   * Starts an upbeat 120 BPM jungle marimba + bongo groove for the Dance action.
   */
  public startDanceGroove(): void {
    this.stopDanceGroove();
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;

    this.danceStep = 0;
    const melody = [392.0, 440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0];

    const tick = () => {
      if (this.muted || !this.ctx || !this.masterGain || this.danceTimer === null) return;
      const now = this.ctx.currentTime;
      const step = this.danceStep % 8;

      // Bongo / bass thump on beats (even steps)
      if (step % 2 === 0) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        const punch = step === 0 || step === 4 ? 145 : 185;
        kick.frequency.setValueAtTime(punch, now);
        kick.frequency.exponentialRampToValueAtTime(62, now + 0.11);
        kGain.gain.setValueAtTime(0.0001, now);
        kGain.gain.linearRampToValueAtTime(0.18, now + 0.01);
        kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        kick.connect(kGain);
        kGain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.15);
      }

      // Light shaker / rim click on off-beats
      if (step % 2 === 1 && this.noiseBuffer) {
        const sSrc = this.ctx.createBufferSource();
        sSrc.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3200;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.0001, now);
        sg.gain.linearRampToValueAtTime(0.045, now + 0.008);
        sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        sSrc.connect(hp);
        hp.connect(sg);
        sg.connect(this.masterGain);
        sSrc.start(now, (step * 0.13) % 1.4, 0.06);
      }

      // Cheerful jungle marimba pattern
      const noteFreq = melody[step];
      const marimba = this.ctx.createOscillator();
      const mGain = this.ctx.createGain();
      marimba.type = 'triangle';
      marimba.frequency.setValueAtTime(noteFreq, now);
      mGain.gain.setValueAtTime(0.0001, now);
      mGain.gain.linearRampToValueAtTime(step % 2 === 0 ? 0.11 : 0.08, now + 0.012);
      mGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      marimba.connect(mGain);
      mGain.connect(this.masterGain);
      marimba.start(now);
      marimba.stop(now + 0.21);

      this.danceStep++;
    };

    // 250ms = eighth note at 120 BPM
    this.danceTimer = window.setInterval(tick, 250);
    tick();
  }

  public stopDanceGroove(): void {
    if (this.danceTimer !== null) {
      window.clearInterval(this.danceTimer);
      this.danceTimer = null;
    }
    this.danceStep = 0;
  }
}
