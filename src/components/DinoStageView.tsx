import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GROUP_META, type Dinosaur } from '../data/dinosaurs';
import { drawDinosaur, type DinoMood } from './DinoRenderer';
import { speakCorrectFeedback, stopRoar, stopSpeech } from './SpeechEngine';

interface DinoStageViewProps {
  dino: Dinosaur;
  seenCount: number;
  isFirstTry: boolean;
  muted: boolean;
  onBack: () => void;
  onClose: () => void;
  onFeedSound?: () => void;
  onRoarSound?: (dino: Dinosaur) => void;
  onStartDance?: () => void;
  onStopDance?: () => void;
}

type StageParticle =
  | {
      kind: 'food';
      foodType: 'leaf' | 'berry' | 'drumstick' | 'fish';
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      vrot: number;
      life: number;
      maxLife: number;
      scale: number;
    }
  | {
      kind: 'wave';
      x: number;
      y: number;
      radius: number;
      maxRadius: number;
      life: number;
      maxLife: number;
    }
  | {
      kind: 'symbol';
      glyph: 'heart' | 'star' | 'note1' | 'note2';
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      size: number;
      life: number;
      maxLife: number;
    }
  | {
      kind: 'dust';
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      color: string;
      life: number;
      maxLife: number;
    };

function drawFoodItem(
  ctx: CanvasRenderingContext2D,
  foodType: 'leaf' | 'berry' | 'drumstick' | 'fish',
  x: number,
  y: number,
  rot: number,
  scale: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  if (foodType === 'leaf') {
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-18, 4);
    ctx.quadraticCurveTo(-4, -18, 20, -4);
    ctx.quadraticCurveTo(2, 18, -18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, 3);
    ctx.lineTo(14, -3);
    ctx.stroke();
  } else if (foodType === 'berry') {
    const spots = [
      [-6, -3],
      [6, -2],
      [0, 6],
    ];
    for (const [bx, by] of spots) {
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#881337';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(bx - 2.3, by - 2.3, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -18);
    ctx.stroke();
  } else if (foodType === 'drumstick') {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-20, -3.5, 16, 7, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-20, -3.5, 3.8, 0, Math.PI * 2);
    ctx.arc(-20, 3.5, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(6, 0, 15, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(9, -3, 7, 4, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Fish snack for spinosaurids / feathered hunters
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(2, 0, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-22, -7);
    ctx.lineTo(-22, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(10, -2, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSymbolParticle(
  ctx: CanvasRenderingContext2D,
  p: Extract<StageParticle, { kind: 'symbol' }>,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  ctx.fillStyle = p.color;

  if (p.glyph === 'heart') {
    const s = p.size * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.6);
    ctx.bezierCurveTo(-s * 1.4, -s * 0.3, -s * 0.7, -s * 1.3, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.7, -s * 1.3, s * 1.4, -s * 0.3, 0, s * 0.6);
    ctx.fill();
  } else if (p.glyph === 'star') {
    const spikes = 4;
    const outer = p.size * 0.65;
    const inner = p.size * 0.25;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / spikes;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.font = `800 ${Math.round(p.size * 1.35)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4;
    ctx.fillText(p.glyph === 'note1' ? '♪' : '♫', 0, 0);
  }

  ctx.restore();
}

export const DinoStageView: React.FC<DinoStageViewProps> = ({
  dino,
  seenCount,
  isFirstTry,
  muted,
  onBack,
  onClose,
  onFeedSound,
  onRoarSound,
  onStartDance,
  onStopDance,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<StageParticle[]>([]);
  const shakeTimerRef = useRef(0);
  const burstTimeoutRef = useRef<number | null>(null);
  const danceNoteClockRef = useRef(0);

  const [isDancing, setIsDancing] = useState(false);
  const [burstMood, setBurstMood] = useState<'eating' | 'roaring' | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const activeMood: DinoMood = burstMood ?? (isDancing ? 'dancing' : 'idle');
  const activeMoodRef = useRef<DinoMood>(activeMood);
  activeMoodRef.current = activeMood;

  const isDancingRef = useRef(isDancing);
  isDancingRef.current = isDancing;

  const reducedMotionRef = useRef(prefersReducedMotion);
  reducedMotionRef.current = prefersReducedMotion;

  const groupMeta = GROUP_META[dino.group];
  const firstLetter = dino.name.slice(0, 1);
  const restName = dino.name.slice(1);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Sync dance groove & roar mute state
  useEffect(() => {
    if (muted) {
      stopRoar();
    }
    if (isDancing && !muted) {
      onStartDance?.();
    } else {
      onStopDance?.();
    }
  }, [isDancing, muted, onStartDance, onStopDance]);

  // Reset burst/particles if the displayed species changes & always cleanup on unmount
  useEffect(() => {
    particlesRef.current = [];
    shakeTimerRef.current = 0;
    return () => {
      if (burstTimeoutRef.current !== null) {
        window.clearTimeout(burstTimeoutRef.current);
        burstTimeoutRef.current = null;
      }
      stopSpeech();
      stopRoar();
      onStopDance?.();
    };
  }, [dino.id, onStopDance]);

  const clearBurstTimer = () => {
    if (burstTimeoutRef.current !== null) {
      window.clearTimeout(burstTimeoutRef.current);
      burstTimeoutRef.current = null;
    }
  };

  const triggerFeed = useCallback(() => {
    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth || 720 : 720;
    const h = canvas ? canvas.clientHeight || 420 : 420;
    const targetX = w * 0.64;
    const targetY = h * 0.44;

    const isFishHunter =
      dino.id === 'spinosaurus' ||
      dino.id === 'baryonyx' ||
      dino.id === 'suchomimus' ||
      dino.id === 'irritator';
    const primaryFood: 'leaf' | 'berry' | 'drumstick' | 'fish' = isFishHunter
      ? 'fish'
      : dino.group === 'carnivore'
        ? 'drumstick'
        : 'leaf';
    const secondaryFood: 'leaf' | 'berry' | 'drumstick' | 'fish' =
      dino.group === 'carnivore' ? (isFishHunter ? 'drumstick' : 'fish') : 'berry';

    particlesRef.current.push(
      {
        kind: 'food',
        foodType: primaryFood,
        x: targetX + w * 0.08,
        y: h * 0.1,
        vx: -w * 0.055,
        vy: h * 0.24,
        rot: -0.25,
        vrot: 1.6,
        life: 0,
        maxLife: 0.95,
        scale: Math.max(1.05, Math.min(1.5, w / 520)),
      },
      {
        kind: 'food',
        foodType: secondaryFood,
        x: targetX + w * 0.02,
        y: h * 0.06,
        vx: -w * 0.02,
        vy: h * 0.21,
        rot: 0.2,
        vrot: -1.4,
        life: 0,
        maxLife: 1.12,
        scale: Math.max(1.0, Math.min(1.4, w / 540)),
      }
    );

    const heartColors = ['#fb7185', '#fde047', '#4ade80', '#f472b6'];
    for (let i = 0; i < 8; i++) {
      particlesRef.current.push({
        kind: 'symbol',
        glyph: i % 2 === 0 ? 'heart' : 'star',
        x: targetX + (Math.random() - 0.5) * 90,
        y: targetY + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 75,
        vy: -55 - Math.random() * 65,
        color: heartColors[i % heartColors.length],
        size: 16 + Math.random() * 10,
        life: -0.25 - i * 0.08,
        maxLife: 1.25,
      });
    }

    for (let i = 0; i < 6; i++) {
      particlesRef.current.push({
        kind: 'dust',
        x: targetX + (Math.random() - 0.5) * 50,
        y: targetY + 12,
        vx: (Math.random() - 0.5) * 110,
        vy: -30 + (Math.random() - 0.5) * 70,
        radius: 3 + Math.random() * 4,
        color: dino.group === 'carnivore' ? '#fbbf24' : '#86efac',
        life: -0.35 - Math.random() * 0.3,
        maxLife: 0.85,
      });
    }

    onFeedSound?.();
    clearBurstTimer();
    setBurstMood('eating');
    burstTimeoutRef.current = window.setTimeout(() => {
      setBurstMood(null);
      burstTimeoutRef.current = null;
    }, 1650);
  }, [dino.group, dino.id, onFeedSound]);

  const triggerRoar = useCallback(() => {
    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth || 720 : 720;
    const h = canvas ? canvas.clientHeight || 420 : 420;
    const mouthX = w * 0.65;
    const mouthY = h * 0.42;

    for (let i = 0; i < 3; i++) {
      particlesRef.current.push({
        kind: 'wave',
        x: mouthX,
        y: mouthY,
        radius: 18,
        maxRadius: Math.min(w, h) * (0.34 + i * 0.07),
        life: -i * 0.16,
        maxLife: 0.88,
      });
    }

    for (let i = 0; i < 10; i++) {
      particlesRef.current.push({
        kind: 'dust',
        x: w * (0.36 + Math.random() * 0.28),
        y: h * 0.78 + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 160,
        vy: -25 - Math.random() * 45,
        radius: 6 + Math.random() * 10,
        color: 'rgba(217, 198, 150, 0.72)',
        life: 0,
        maxLife: 0.85 + Math.random() * 0.3,
      });
    }

    shakeTimerRef.current = 0.62;
    onRoarSound?.(dino);
    clearBurstTimer();
    setBurstMood('roaring');
    burstTimeoutRef.current = window.setTimeout(() => {
      setBurstMood(null);
      burstTimeoutRef.current = null;
    }, 1250);
  }, [dino, onRoarSound]);

  const toggleDance = useCallback(() => {
    setIsDancing((prev) => {
      const next = !prev;
      if (next) {
        clearBurstTimer();
        setBurstMood(null);
        const canvas = canvasRef.current;
        const w = canvas ? canvas.clientWidth || 720 : 720;
        const h = canvas ? canvas.clientHeight || 420 : 420;
        const colors = ['#fde047', '#38bdf8', '#f472b6', '#4ade80'];
        for (let i = 0; i < 6; i++) {
          particlesRef.current.push({
            kind: 'symbol',
            glyph: i % 2 === 0 ? 'note1' : 'note2',
            x: w * (0.28 + Math.random() * 0.44),
            y: h * (0.36 + Math.random() * 0.24),
            vx: (Math.random() - 0.5) * 45,
            vy: -48 - Math.random() * 42,
            color: colors[i % colors.length],
            size: 18 + Math.random() * 8,
            life: -i * 0.06,
            maxLife: 1.5,
          });
        }
      }
      return next;
    });
  }, []);

  const handleSpeakFact = useCallback(() => {
    void speakCorrectFeedback(dino.id, `${dino.phonetic}! ${dino.fact}`, {
      muted,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  }, [dino, muted]);

  // Keyboard shortcuts while interactive stage is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'f') {
        e.preventDefault();
        triggerFeed();
      } else if (key === 'r') {
        e.preventDefault();
        triggerRoar();
      } else if (key === 'd') {
        e.preventDefault();
        toggleDance();
      } else if (key === 'backspace') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, toggleDance, triggerFeed, triggerRoar]);

  // Live full-stage canvas animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.round(rect.width * dpr));
      const nextH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const frame = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const elapsed = (nowTs - startTs) / 1000;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const mood = activeMoodRef.current;
      const reduced = reducedMotionRef.current;

      // Spawn steady musical notes while dancing
      if (isDancingRef.current && mood === 'dancing') {
        danceNoteClockRef.current += dt;
        if (danceNoteClockRef.current >= 0.34) {
          danceNoteClockRef.current = 0;
          const noteColors = ['#fde047', '#38bdf8', '#f472b6', '#4ade80', '#fb923c'];
          particlesRef.current.push({
            kind: 'symbol',
            glyph: Math.random() < 0.5 ? 'note1' : 'note2',
            x: w * (0.28 + Math.random() * 0.44),
            y: h * (0.42 + Math.random() * 0.16),
            vx: (Math.random() - 0.5) * 38,
            vy: -44 - Math.random() * 34,
            color: noteColors[Math.floor(Math.random() * noteColors.length)],
            size: 18 + Math.random() * 8,
            life: 0,
            maxLife: 1.55,
          });
        }
      }

      if (shakeTimerRef.current > 0) {
        shakeTimerRef.current = Math.max(0, shakeTimerRef.current - dt);
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Gentle screen shake on Roar
      if (shakeTimerRef.current > 0 && !reduced) {
        const intensity = (shakeTimerRef.current / 0.62) * 7.5;
        ctx.translate(
          (Math.random() - 0.5) * intensity * 2,
          (Math.random() - 0.5) * intensity * 1.4
        );
      }

      // 1. Sunlit jungle clearing backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, '#052218');
      skyGrad.addColorStop(0.55, '#0d412d');
      skyGrad.addColorStop(1, '#08271b');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-16, -16, w + 32, h + 32);

      // Diagonal sunbeams (pulse lightly to the beat while dancing)
      const beatGlow =
        mood === 'dancing' && !reduced
          ? 0.08 + Math.abs(Math.sin(elapsed * Math.PI * 2)) * 0.08
          : 0.075;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.fillStyle =
          mood === 'dancing' && i === 1
            ? `rgba(250, 204, 21, ${beatGlow + 0.04})`
            : `rgba(253, 224, 71, ${beatGlow})`;
        ctx.beginPath();
        const beamX = w * (0.24 + i * 0.25);
        ctx.moveTo(beamX - w * 0.08, 0);
        ctx.lineTo(beamX + w * 0.06, 0);
        ctx.lineTo(beamX + w * 0.22, h);
        ctx.lineTo(beamX - w * 0.02, h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Background clearing foliage silhouettes along left/right margins
      ctx.fillStyle = 'rgba(4, 26, 18, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.72, w * 0.16, h * 0.45, 0.18, 0, Math.PI * 2);
      ctx.ellipse(w, h * 0.7, w * 0.16, h * 0.45, -0.18, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit mossy stage mound
      const groundGrad = ctx.createRadialGradient(w * 0.5, h * 0.79, 10, w * 0.5, h * 0.79, w * 0.48);
      groundGrad.addColorStop(0, mood === 'dancing' ? '#2c6f46' : '#245e3b');
      groundGrad.addColorStop(0.65, '#133d25');
      groundGrad.addColorStop(1, 'rgba(8, 39, 27, 0)');
      ctx.fillStyle = groundGrad;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.81, w * 0.46, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Soundwave rings behind/around the roaring dinosaur
      const nextParticles: StageParticle[] = [];
      for (const p of particlesRef.current) {
        p.life += dt;
        if (p.life < 0) {
          nextParticles.push(p);
          continue;
        }
        if (p.life >= p.maxLife) continue;
        nextParticles.push(p);

        if (p.kind === 'wave') {
          const t = p.life / p.maxLife;
          const r = p.radius + (p.maxRadius - p.radius) * t;
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.78;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = Math.max(2, 6 * (1 - t));
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, -0.65, 0.65);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.86, -0.5, 0.5);
          ctx.stroke();
          ctx.restore();
        }
      }
      particlesRef.current = nextParticles;

      // 3. Center-stage procedural dinosaur
      const stageDinoW = Math.min(w * 0.78, h * 1.15);
      const stageDinoH = Math.min(h * 0.74, stageDinoW * 0.72);
      const dinoX = (w - stageDinoW) * 0.5;
      const dinoY = (h - stageDinoH) * 0.5 - h * 0.02;

      drawDinosaur(ctx, dino, {
        x: dinoX,
        y: dinoY,
        width: stageDinoW,
        height: stageDinoH,
        time: elapsed,
        mood,
        rimLight: true,
        reducedMotion: reduced,
      });

      // 4. Foreground particles: food snacks, hearts, stars, dust, musical notes
      for (const p of particlesRef.current) {
        if (p.life < 0) continue;
        const t = p.life / p.maxLife;
        const alpha = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : Math.min(1, t * 5);

        if (p.kind === 'food') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 120 * dt;
          p.rot += p.vrot * dt;
          drawFoodItem(ctx, p.foodType, p.x, p.y, p.rot, p.scale, alpha);
        } else if (p.kind === 'symbol') {
          p.x += p.vx * dt + Math.sin(elapsed * 4 + p.size) * 14 * dt;
          p.y += p.vy * dt;
          drawSymbolParticle(ctx, p, alpha);
        } else if (p.kind === 'dust') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.save();
          ctx.globalAlpha = alpha * 0.8;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * (1 + t * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [dino]);

  return (
    <div className="dino-stage-shell">
      <div className="dino-stage-header">
        <button
          type="button"
          className="stage-back-btn"
          onClick={onBack}
          aria-label="Back to Field Guide"
        >
          ← Back to Guide
        </button>

        <div className="dino-stage-title-group">
          <h1 className="dino-stage-name">
            <span className="dino-stage-first-letter" style={{ color: groupMeta.border }}>
              {firstLetter}
            </span>
            <span>{restName}</span>
          </h1>
          <div className="dino-stage-meta">
            <span
              className="group-badge"
              style={{
                backgroundColor: groupMeta.bg,
                borderColor: groupMeta.border,
                color: groupMeta.text,
              }}
            >
              {groupMeta.label}
            </span>
            <span className="dino-stage-phonetic">{dino.phonetic}</span>
            {isFirstTry && <span className="dino-stage-badge-pill">★ First Try</span>}
            {seenCount > 0 && <span className="dino-stage-badge-pill">Spotted ×{seenCount}</span>}
          </div>
        </div>

        <div className="dino-stage-header-actions">
          <button
            type="button"
            className={`stage-speak-btn ${isSpeaking ? 'is-speaking' : ''}`}
            onClick={handleSpeakFact}
            aria-pressed={isSpeaking}
            aria-label={`Hear ${dino.name} fun fact`}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                fill="currentColor"
                d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"
              />
            </svg>
            <span>Hear Fact</span>
          </button>

          <button
            type="button"
            className="guide-close-btn"
            onClick={onClose}
            aria-label="Close Field Guide"
          >
            ✕ Close
          </button>
        </div>
      </div>

      <div className="dino-stage-viewport">
        <canvas
          ref={canvasRef}
          className="dino-stage-canvas"
          onClick={triggerRoar}
          role="img"
          aria-label={`${dino.name} interactive jungle clearing. Tap to make it roar.`}
        />

        <div className="dino-stage-caption">
          <span className="dino-stage-clue">
            <strong>Look for:</strong> {dino.clue}
          </span>
          {isDancing && <span className="dino-stage-groove-pill">🎵 Dance Groove On</span>}
        </div>
      </div>

      <div className="dino-stage-actions">
        <button
          type="button"
          className={`stage-action-btn is-feed ${activeMood === 'eating' ? 'is-active' : ''}`}
          onClick={triggerFeed}
        >
          <span className="stage-action-icon" aria-hidden="true">
            {dino.group === 'carnivore' ? '🍖' : '🌿'}
          </span>
          <span className="stage-action-label">Feed</span>
        </button>

        <button
          type="button"
          className={`stage-action-btn is-roar ${activeMood === 'roaring' ? 'is-active' : ''}`}
          onClick={triggerRoar}
        >
          <span className="stage-action-icon" aria-hidden="true">
            🦖
          </span>
          <span className="stage-action-label">Roar</span>
        </button>

        <button
          type="button"
          className={`stage-action-btn is-dance ${isDancing ? 'is-active' : ''}`}
          aria-pressed={isDancing}
          onClick={toggleDance}
        >
          <span className="stage-action-icon" aria-hidden="true">
            🎵
          </span>
          <span className="stage-action-label">{isDancing ? 'Stop Dance' : 'Dance'}</span>
        </button>
      </div>
    </div>
  );
};
