import type { Dinosaur } from '../data/dinosaurs';
import { drawDinosaur, type DinoMood } from './DinoRenderer';

export type ScenePhase =
  | 'TITLE'
  | 'WALKING'
  | 'RUSTLE_ALERT'
  | 'ENCOUNTER'
  | 'FEEDBACK';

export interface SceneRenderState {
  phase: ScenePhase;
  activeDino: Dinosaur | null;
  dinoMood: DinoMood;
  paused: boolean;
  biomeIndex?: number;
  clueActive?: boolean;
}

interface BiomeTheme {
  skyStops: [string, string, string, string];
  sunGlowCenter: string;
  sunGlowMid: string;
  beamTop: string;
  beamMid: string;
  fireflies: boolean;
}

const BIOME_THEMES: BiomeTheme[] = [
  {
    // 0: Morning Emerald Mist
    skyStops: ['#072a24', '#0f4c3a', '#17593d', '#082017'],
    sunGlowCenter: 'rgba(253, 230, 138, 0.46)',
    sunGlowMid: 'rgba(74, 222, 128, 0.22)',
    beamTop: 'rgba(254, 240, 138, 0.13)',
    beamMid: 'rgba(134, 239, 172, 0.06)',
    fireflies: false,
  },
  {
    // 1: Sunlit Golden Canopy
    skyStops: ['#0b3526', '#165e3e', '#226c40', '#092417'],
    sunGlowCenter: 'rgba(254, 240, 138, 0.58)',
    sunGlowMid: 'rgba(163, 230, 53, 0.24)',
    beamTop: 'rgba(253, 224, 71, 0.18)',
    beamMid: 'rgba(163, 230, 53, 0.08)',
    fireflies: false,
  },
  {
    // 2: Amber Prehistoric Sunset
    skyStops: ['#281d38', '#5b313a', '#244b35', '#091f17'],
    sunGlowCenter: 'rgba(253, 186, 116, 0.54)',
    sunGlowMid: 'rgba(244, 114, 182, 0.18)',
    beamTop: 'rgba(253, 186, 116, 0.17)',
    beamMid: 'rgba(251, 146, 60, 0.07)',
    fireflies: false,
  },
  {
    // 3: Firefly Emerald Dusk
    skyStops: ['#041720', '#093435', '#0f4736', '#051712'],
    sunGlowCenter: 'rgba(110, 231, 183, 0.36)',
    sunGlowMid: 'rgba(56, 189, 248, 0.16)',
    beamTop: 'rgba(167, 243, 208, 0.1)',
    beamMid: 'rgba(56, 189, 248, 0.05)',
    fireflies: true,
  },
];

interface Dragonfly {
  baseX: number;
  baseY: number;
  speed: number;
  phase: number;
  color: string;
}

interface Footprint {
  z: number;
  side: -1 | 1;
}

interface TreeProp {
  z: number;
  side: -1 | 1;
  offsetX: number; // radial lateral offset from trail center
  archSpan: number;
  width: number;
  hueShift: number;
  hasVines: boolean;
}

interface FernProp {
  z: number;
  xNorm: number; // -1.2 to +1.2 spread around trail (never edge-clumped)
  scale: number;
  fronds: number;
  tint: number;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'leaf' | 'confetti';
}

export class JungleScene {
  private trees: TreeProp[] = [];
  private ferns: FernProp[] = [];
  private motes: DustMote[] = [];
  private dragonflies: Dragonfly[] = [];
  private footprints: Footprint[] = [];
  private particles: Particle[] = [];

  private time = 0;
  private walkPhase = 0;
  private walkSpeed = 0;
  private walkBoost = 0;
  private partAmount = 0; // 0 = closed bush/trail, 1 = clearing wide open
  private rustleShake = 0;
  private lastStepIndex = -1;
  private prevPhase: ScenePhase = 'TITLE';

  public reducedMotion = false;
  public onFootstep?: (stepIndex: number) => void;

  constructor() {
    this.initProps();
  }

  private initProps(): void {
    this.trees = [];
    for (let i = 0; i < 16; i++) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      // Distribute trunks from near-trail to mid-outer so there's zero edge-clumping
      const band = (i % 4) / 3;
      this.trees.push({
        z: 0.08 + (i / 16) * 0.92,
        side,
        offsetX: 0.24 + band * 0.56 + (i % 3) * 0.04,
        archSpan: 0.35 + (i % 5) * 0.08,
        width: 26 + (i % 4) * 11,
        hueShift: i % 3,
        hasVines: i % 2 === 0,
      });
    }

    this.ferns = [];
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      // Distributed across left, right, and near-trail foreground
      const spread = 0.16 + ((i * 7) % 11) * 0.095;
      this.ferns.push({
        z: 0.06 + (i / 22) * 0.94,
        xNorm: side * spread,
        scale: 0.78 + (i % 4) * 0.16,
        fronds: 5 + (i % 3),
        tint: i % 3,
      });
    }

    this.motes = [];
    for (let i = 0; i < 38; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random() * 0.82,
        r: 1.4 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 0.014,
        vy: -0.005 - Math.random() * 0.012,
        alpha: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const flyColors = ['#38bdf8', '#facc15', '#f472b6'];
    this.dragonflies = [0, 1, 2].map((i) => ({
      baseX: 0.22 + i * 0.26,
      baseY: 0.25 + (i % 2) * 0.14,
      speed: 0.8 + i * 0.25,
      phase: i * 2.1,
      color: flyColors[i],
    }));

    this.footprints = [];
    for (let i = 0; i < 8; i++) {
      this.footprints.push({
        z: 0.14 + (i / 8) * 0.86,
        side: i % 2 === 0 ? -1 : 1,
      });
    }
  }

  public nudgeWalkBoost(): void {
    this.walkBoost = 0.55;
  }

  public getDinoBounds(
    w: number,
    h: number,
    phase: ScenePhase
  ): { x: number; y: number; width: number; height: number; bottom: number } {
    const isShortLandscape = h < 540;
    const isMobile = w < 640;
    const stageTop = isShortLandscape ? 46 : isMobile ? 54 : 64;
    const bottomRatio =
      phase === 'ENCOUNTER' ? (isShortLandscape ? 0.58 : 0.63) : 0.68;
    const stageBottom = h * bottomRatio;
    const stageH = Math.max(130, stageBottom - stageTop);
    const stageW = Math.min(w * 0.9, stageH * 1.48);
    return {
      x: w * 0.5 - stageW * 0.5,
      y: stageTop,
      width: stageW,
      height: stageH,
      bottom: stageBottom,
    };
  }

  public hitTestDino(px: number, py: number, w: number, h: number, phase: ScenePhase): boolean {
    if (phase !== 'ENCOUNTER' && phase !== 'FEEDBACK') return false;
    const b = this.getDinoBounds(w, h, phase);
    return px >= b.x && px <= b.x + b.width && py >= b.y && py <= b.y + b.height;
  }

  public triggerSparklePuff(cx: number, cy: number): void {
    const colors = ['#fde047', '#fef08a', '#4ade80', '#38bdf8'];
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 75 + Math.random() * 170;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 40,
        y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 75,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.75 + Math.random() * 0.4,
        kind: i % 2 === 0 ? 'confetti' : 'leaf',
      });
    }
  }

  public triggerRustleBurst(w: number, h: number): void {
    const colors = ['#4ade80', '#22c55e', '#84cc16', '#16a34a', '#bef264'];
    const cx = w * 0.5;
    const cy = h * 0.56;
    for (let i = 0; i < 20; i++) {
      const angle = -Math.PI + Math.random() * Math.PI * 1.1;
      const speed = 90 + Math.random() * 190;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 90,
        y: cy + (Math.random() - 0.5) * 35,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        size: 7 + Math.random() * 8,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.85 + Math.random() * 0.45,
        kind: 'leaf',
      });
    }
  }

  public triggerCelebrationBurst(w: number, h: number): void {
    const colors = ['#fde047', '#4ade80', '#38bdf8', '#fb923c', '#f472b6', '#a78bfa'];
    const cx = w * 0.5;
    const cy = h * 0.36;
    for (let i = 0; i < 42; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 280;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 80,
        y: cy + (Math.random() - 0.5) * 50,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 130,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        size: 6 + Math.random() * 7,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 1.25 + Math.random() * 0.7,
        kind: i % 3 === 0 ? 'leaf' : 'confetti',
      });
    }
  }

  public update(dt: number, state: SceneRenderState, w: number, h: number): void {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;

    if (state.phase !== this.prevPhase) {
      if (state.phase === 'RUSTLE_ALERT') {
        this.triggerRustleBurst(w, h);
      }
      this.prevPhase = state.phase;
    }

    if (state.paused) return;

    // Target speed & clearing parting per state
    let targetSpeed = 0;
    let targetPart = 0;

    if (state.phase === 'TITLE') {
      targetSpeed = 0.09;
      targetPart = 0.12;
    } else if (state.phase === 'WALKING') {
      targetSpeed = 0.44 + this.walkBoost;
      targetPart = 0;
    } else if (state.phase === 'RUSTLE_ALERT') {
      targetSpeed = 0.06;
      targetPart = 0.08;
      this.rustleShake = 1;
    } else {
      // ENCOUNTER or FEEDBACK
      targetSpeed = 0;
      targetPart = 1;
      this.rustleShake *= 0.85;
    }

    this.walkBoost = Math.max(0, this.walkBoost - clampedDt * 0.9);
    this.walkSpeed += (targetSpeed - this.walkSpeed) * Math.min(1, clampedDt * 5.5);
    this.partAmount += (targetPart - this.partAmount) * Math.min(1, clampedDt * 4.8);

    if (state.phase !== 'RUSTLE_ALERT') {
      this.rustleShake *= 0.88;
    }

    // Advance 2.5D props toward camera
    if (this.walkSpeed > 0.002) {
      const dz = this.walkSpeed * clampedDt;
      for (const tree of this.trees) {
        tree.z += dz * 0.65;
        if (tree.z > 1.04) {
          tree.z -= 0.96;
        }
      }
      for (const fern of this.ferns) {
        fern.z += dz * 0.95;
        if (fern.z > 1.06) {
          fern.z -= 0.98;
        }
      }
      for (const fp of this.footprints) {
        fp.z += dz * 0.92;
        if (fp.z > 1.02) {
          fp.z -= 0.88;
        }
      }
    }

    // Sinusoidal walking head-bob & footstep sync
    if (state.phase === 'WALKING') {
      this.walkPhase += clampedDt * 7.6;
      const currentStep = Math.floor((this.walkPhase + Math.PI * 0.5) / Math.PI);
      if (currentStep !== this.lastStepIndex) {
        this.lastStepIndex = currentStep;
        this.onFootstep?.(currentStep);
      }
    } else {
      this.lastStepIndex = -1;
      // Ease walkPhase smoothly back to neutral
      this.walkPhase += clampedDt * 2;
    }

    // Dust motes
    for (const m of this.motes) {
      m.x += m.vx * clampedDt;
      m.y += m.vy * clampedDt;
      if (m.y < -0.05) {
        m.y = 0.86;
        m.x = Math.random();
      }
      if (m.x < 0) m.x += 1;
      if (m.x > 1) m.x -= 1;
    }

    // Leaf/confetti particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += clampedDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 260 * clampedDt;
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.rot += p.vRot * clampedDt;
    }
  }

  public render(ctx: CanvasRenderingContext2D, w: number, h: number, state: SceneRenderState): void {
    const bobAmp = state.phase === 'WALKING' && !this.reducedMotion ? 1 : 0;
    const bobY = bobAmp * Math.abs(Math.sin(this.walkPhase)) * 10;
    const bobX = bobAmp * Math.cos(this.walkPhase) * 5;

    const vx = w * 0.5 + bobX * 0.4;
    const vy = h * 0.42 + bobY * 0.45;
    const biome = BIOME_THEMES[(state.biomeIndex ?? 0) % BIOME_THEMES.length];

    // ------------------------------------------------------------------
    // LAYER 1: Misty prehistoric sky & sunlit canopy glow (4 cycling moods)
    // ------------------------------------------------------------------
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, biome.skyStops[0]);
    skyGrad.addColorStop(0.38, biome.skyStops[1]);
    skyGrad.addColorStop(0.68, biome.skyStops[2]);
    skyGrad.addColorStop(1, biome.skyStops[3]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Central sunlit clearing glow behind vanishing point
    const sunGlow = ctx.createRadialGradient(vx, vy * 0.88, 12, vx, vy, Math.max(w, h) * 0.56);
    sunGlow.addColorStop(0, biome.sunGlowCenter);
    sunGlow.addColorStop(0.28, biome.sunGlowMid);
    sunGlow.addColorStop(0.65, 'rgba(13, 74, 54, 0.08)');
    sunGlow.addColorStop(1, 'rgba(5, 24, 18, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // ------------------------------------------------------------------
    // LAYER 2: Distant prehistoric volcano ridge & jungle silhouettes
    // ------------------------------------------------------------------
    this.drawDistantCanopy(ctx, w, h, vx, vy);

    // Ground & winding jungle trail + subtle dino footprints
    this.drawTrailGround(ctx, w, h, vx, vy, bobY);

    // ------------------------------------------------------------------
    // LAYER 3: Mid-ground mossy trunks & overhead canopy boughs (sorted back-to-front)
    // ------------------------------------------------------------------
    const sortedTrees = [...this.trees].sort((a, b) => a.z - b.z);
    for (const tree of sortedTrees) {
      this.drawParallaxTree(ctx, w, h, vx, vy, bobX, bobY, tree);
    }

    // ------------------------------------------------------------------
    // LAYER 4: Volumetric diagonal sunbeams + drifting dust motes / fireflies
    // ------------------------------------------------------------------
    this.drawSunbeamsAndMotes(ctx, w, h, vx, vy, biome);
    this.drawDragonflies(ctx, w, h);

    // ------------------------------------------------------------------
    // LAYER 5: Layered fern/palm clusters in perspective
    // ------------------------------------------------------------------
    const sortedFerns = [...this.ferns].sort((a, b) => a.z - b.z);
    for (const fern of sortedFerns) {
      if (fern.z < 0.72) {
        this.drawParallaxFern(ctx, w, h, vx, vy, bobX, bobY, fern);
      }
    }

    // ------------------------------------------------------------------
    // ENCOUNTER CLEARING & DINOSAUR STAGE (upper ~62% of viewport)
    // ------------------------------------------------------------------
    if ((state.phase === 'ENCOUNTER' || state.phase === 'FEEDBACK') && state.activeDino) {
      const reveal = Math.min(1, this.partAmount * 1.15);
      const bounds = this.getDinoBounds(w, h, state.phase);

      // Sunlit clearing spotlight (extra radiant when Clue Spotlight is active)
      ctx.save();
      ctx.globalAlpha = reveal;
      const spotGrad = ctx.createRadialGradient(
        w * 0.5,
        bounds.bottom - 16,
        10,
        w * 0.5,
        bounds.bottom - 16,
        bounds.width * 0.52
      );
      spotGrad.addColorStop(
        0,
        state.clueActive ? 'rgba(253, 224, 71, 0.58)' : 'rgba(254, 240, 138, 0.36)'
      );
      spotGrad.addColorStop(0.55, 'rgba(74, 222, 128, 0.16)');
      spotGrad.addColorStop(1, 'rgba(16, 65, 44, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.ellipse(
        w * 0.5,
        bounds.bottom - 12,
        bounds.width * 0.5,
        bounds.height * 0.16,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (state.clueActive) {
        const auraGrad = ctx.createRadialGradient(
          w * 0.5,
          bounds.y + bounds.height * 0.45,
          12,
          w * 0.5,
          bounds.y + bounds.height * 0.45,
          bounds.width * 0.45
        );
        auraGrad.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
        auraGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(w * 0.5, bounds.y + bounds.height * 0.45, bounds.width * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      drawDinosaur(ctx, state.activeDino, {
        x: bounds.x,
        y: bounds.y + (1 - reveal) * 18,
        width: bounds.width,
        height: bounds.height,
        time: this.time,
        mood: state.dinoMood,
        rimLight: true,
        reducedMotion: this.reducedMotion,
      });
      ctx.restore();
    }

    // Foreground ferns (z >= 0.72)
    for (const fern of sortedFerns) {
      if (fern.z >= 0.72) {
        this.drawParallaxFern(ctx, w, h, vx, vy, bobX, bobY, fern);
      }
    }

    // ------------------------------------------------------------------
    // LAYER 6: Foreground hanging vines + rustling/parting clearing bushes
    // ------------------------------------------------------------------
    this.drawClearingFoliage(ctx, w, h, state);
    this.drawHangingVines(ctx, w, h);
    this.drawParticles(ctx);
  }

  private drawDistantCanopy(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    vx: number,
    vy: number
  ): void {
    ctx.save();
    ctx.fillStyle = '#0a3528';
    const pillars = 12;
    for (let i = 0; i < pillars; i++) {
      const px = (i / (pillars - 1)) * w;
      const distCenter = Math.abs(px - vx) / (w * 0.5);
      const trunkW = 14 + (i % 3) * 8;
      const topY = vy * 0.25 - distCenter * 45;
      ctx.globalAlpha = 0.35 + distCenter * 0.25;
      ctx.fillRect(px - trunkW * 0.5, topY, trunkW, vy + 95 - topY);
    }

    // Distant misty prehistoric ridge & volcano peak
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#072a20';
    ctx.beginPath();
    ctx.moveTo(vx - w * 0.28, vy + 38);
    ctx.lineTo(vx - w * 0.08, vy - 38);
    ctx.lineTo(vx - w * 0.04, vy - 34);
    ctx.lineTo(vx + w * 0.14, vy + 38);
    ctx.closePath();
    ctx.fill();

    // Distant misty canopy hill silhouette
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#0c3b2c';
    ctx.beginPath();
    ctx.moveTo(0, vy + 65);
    for (let x = 0; x <= w; x += 60) {
      const wave = Math.sin(x * 0.012 + 0.8) * 18 + Math.cos(x * 0.024) * 10;
      ctx.lineTo(x, vy + 18 + wave);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawTrailGround(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    vx: number,
    vy: number,
    bobY: number
  ): void {
    const horizonY = vy + 28;
    ctx.save();

    // Lush mossy forest floor
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, '#144933');
    floorGrad.addColorStop(0.45, '#123e2a');
    floorGrad.addColorStop(1, '#071d13');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Winding dirt/moss jungle trail radiating from vanishing point
    const trailGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    trailGrad.addColorStop(0, 'rgba(130, 112, 74, 0.35)');
    trailGrad.addColorStop(0.4, '#4d4129');
    trailGrad.addColorStop(1, '#2c2415');
    ctx.fillStyle = trailGrad;

    const curve = Math.sin(this.walkPhase * 0.25) * 18;
    ctx.beginPath();
    ctx.moveTo(vx - 14, horizonY);
    ctx.lineTo(vx + 14, horizonY);
    ctx.quadraticCurveTo(vx + w * 0.14 + curve, (horizonY + h) * 0.5, w * 0.78, h + bobY);
    ctx.lineTo(w * 0.22, h + bobY);
    ctx.quadraticCurveTo(vx - w * 0.14 + curve, (horizonY + h) * 0.5, vx - 14, horizonY);
    ctx.closePath();
    ctx.fill();

    // Subtle three-toed dinosaur footprints scrolling along the jungle trail
    for (const fp of this.footprints) {
      const p = Math.pow(fp.z, 1.55);
      const fy = horizonY + (h - horizonY) * p;
      const fx = vx + fp.side * (16 + w * 0.07 * p) + Math.sin(this.walkPhase * 0.25) * 12 * (1 - p);
      const r = 3 + p * 8;
      ctx.fillStyle = 'rgba(20, 18, 12, 0.26)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawParallaxTree(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    vx: number,
    vy: number,
    bobX: number,
    bobY: number,
    tree: TreeProp
  ): void {
    const persp = Math.pow(tree.z, 1.55);
    const fog = 1 - Math.min(0.85, tree.z);

    // Part outer trees slightly when clearing opens
    const partPush = this.partAmount * (1 - tree.offsetX * 0.4) * w * 0.11;
    const x =
      vx +
      tree.side * (tree.offsetX * w * 0.56 * persp + partPush * persp) +
      bobX * persp;
    const groundY = vy + 24 + (h - vy + 25) * persp + bobY * persp;
    const trunkW = tree.width * (0.25 + persp * 1.45);
    const topY = -40 * persp;

    ctx.save();
    // Depth fog tinting: distant trees blend into misty emerald
    const baseColors = ['#153d2e', '#1a4733', '#12362a'];
    ctx.fillStyle = baseColors[tree.hueShift];
    ctx.globalAlpha = 0.28 + (1 - fog) * 0.68;

    // Trunk with slight natural taper
    ctx.beginPath();
    ctx.moveTo(x - trunkW * 0.42, topY);
    ctx.lineTo(x + trunkW * 0.42, topY);
    ctx.lineTo(x + trunkW * 0.62, groundY);
    ctx.lineTo(x - trunkW * 0.62, groundY);
    ctx.closePath();
    ctx.fill();

    // Overhead arching canopy bough spanning toward center (prevents edge-clumping!)
    const boughEndX = x - tree.side * (w * 0.24 * tree.archSpan * persp);
    const boughY = Math.max(12, vy * (0.34 - persp * 0.16));
    ctx.beginPath();
    ctx.ellipse(
      (x + boughEndX) * 0.5,
      boughY,
      Math.abs(boughEndX - x) * 0.72 + trunkW,
      (28 + tree.width * 0.8) * (0.35 + persp * 0.7),
      tree.side * -0.18,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Moss highlight on sun-facing side
    if (tree.z > 0.3) {
      ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
      const mossX = tree.side < 0 ? x + trunkW * 0.18 : x - trunkW * 0.45;
      ctx.fillRect(mossX, topY, trunkW * 0.26, groundY - topY);
    }

    ctx.restore();
  }

  private drawSunbeamsAndMotes(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    vx: number,
    vy: number,
    biome: BiomeTheme
  ): void {
    ctx.save();
    const beamOffsets = [-0.26, -0.05, 0.18];
    for (let i = 0; i < beamOffsets.length; i++) {
      const topX = vx + beamOffsets[i] * w;
      const botX = topX + w * 0.16;
      const beamW = w * (0.09 + (i === 1 ? 0.06 : 0));
      const grad = ctx.createLinearGradient(topX, 0, botX, h * 0.78);
      grad.addColorStop(0, biome.beamTop);
      grad.addColorStop(0.55, biome.beamMid);
      grad.addColorStop(1, 'rgba(134, 239, 172, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX - beamW * 0.35, 0);
      ctx.lineTo(topX + beamW * 0.35, 0);
      ctx.lineTo(botX + beamW * 1.15, h * 0.78);
      ctx.lineTo(botX - beamW * 0.65, h * 0.78);
      ctx.closePath();
      ctx.fill();
    }

    // Drifting dust motes (or glowing twilight fireflies in dusk biome)
    for (const m of this.motes) {
      const shimmer = 0.55 + 0.45 * Math.sin(this.time * (biome.fireflies ? 3.2 : 1.8) + m.phase);
      const mx = m.x * w;
      const my = m.y * h;
      if (biome.fireflies) {
        ctx.fillStyle = `rgba(190, 242, 100, ${(0.85 * shimmer).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r * 1.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(254, 249, 195, ${(m.alpha * shimmer).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawDragonflies(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.reducedMotion) return;
    ctx.save();
    for (const fly of this.dragonflies) {
      const fx =
        fly.baseX * w + Math.sin(this.time * fly.speed + fly.phase) * 42;
      const fy =
        fly.baseY * h + Math.cos(this.time * fly.speed * 1.3 + fly.phase) * 18;
      const wing = Math.sin(this.time * 24 + fly.phase) * 4;

      ctx.fillStyle = fly.color;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(fx - 4, fy - wing * 0.5, 5, 2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(fx + 4, fy - wing * 0.5, 5, 2, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParallaxFern(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    vx: number,
    vy: number,
    bobX: number,
    bobY: number,
    fern: FernProp
  ): void {
    const persp = Math.pow(fern.z, 1.5);
    const side = fern.xNorm < 0 ? -1 : 1;
    const partOffset = this.partAmount * side * w * 0.22 * persp;
    const fx = vx + fern.xNorm * w * 0.56 * persp + partOffset + bobX * persp;
    const fy = vy + 28 + (h - vy + 18) * persp + bobY * persp;
    const size = (28 + persp * 95) * fern.scale;

    ctx.save();
    ctx.translate(fx, fy);
    const palette = ['#166534', '#15803d', '#14532d'];
    ctx.fillStyle = palette[fern.tint];
    ctx.globalAlpha = 0.35 + persp * 0.62;

    const sway = this.reducedMotion ? 0 : Math.sin(this.time * 1.7 + fern.xNorm * 5) * 0.05;
    for (let i = 0; i < fern.fronds; i++) {
      const t = i / Math.max(1, fern.fronds - 1);
      const angle = -Math.PI * 0.92 + t * Math.PI * 0.84 + sway;
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(size * 0.5, -size * 0.18, size, 0);
      ctx.quadraticCurveTo(size * 0.5, size * 0.14, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawClearingFoliage(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: SceneRenderState
  ): void {
    // Parting bushes (left & right) + rustling bush cluster ahead
    const shakeX =
      state.phase === 'RUSTLE_ALERT' && !this.reducedMotion
        ? Math.sin(this.time * 42) * 10 * this.rustleShake
        : 0;
    const shakeY =
      state.phase === 'RUSTLE_ALERT' && !this.reducedMotion
        ? Math.cos(this.time * 34) * 5 * this.rustleShake
        : 0;

    // During WALKING / TITLE: bush curtains are further apart; during RUSTLE_ALERT they swell center;
    // during ENCOUNTER/FEEDBACK they slide cleanly off to the sides!
    const curtainOpen =
      state.phase === 'RUSTLE_ALERT'
        ? 0.08
        : state.phase === 'ENCOUNTER' || state.phase === 'FEEDBACK'
        ? this.partAmount
        : 0.42;

    const clusterR = Math.min(w, h) * 0.22;
    const baseY = h * 0.61;

    // Left & right parting bush curtains
    for (const side of [-1, 1] as const) {
      const closedX = w * 0.5 + side * (clusterR * 0.42);
      const openX = side < 0 ? -clusterR * 0.22 : w + clusterR * 0.22;
      const cx = closedX + (openX - closedX) * curtainOpen + (state.phase === 'RUSTLE_ALERT' ? shakeX : 0);
      const cy = baseY + (state.phase === 'RUSTLE_ALERT' ? shakeY : 0);

      this.drawBushCluster(ctx, cx, cy, clusterR, side);
    }

    // Playful glowing eyes peeking out + golden rustle ripple during RUSTLE_ALERT
    if (state.phase === 'RUSTLE_ALERT') {
      ctx.save();
      const pulse = (this.time * 3) % 1;
      ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - pulse) * 0.55})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, baseY, clusterR * (0.7 + pulse * 0.7), clusterR * (0.38 + pulse * 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(w * 0.5 - 12 + shakeX, baseY - 8 + shakeY, 4.2, 0, Math.PI * 2);
      ctx.arc(w * 0.5 + 12 + shakeX, baseY - 8 + shakeY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Playful foreground fern when dinosaur ducks slightly on wrong guess
    if (state.phase === 'ENCOUNTER' && state.dinoMood === 'shy') {
      this.drawBushCluster(ctx, w * 0.5, h * 0.62, clusterR * 0.72, 1, 0.85);
    }
  }

  private drawBushCluster(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    side: -1 | 1,
    alpha = 0.94
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    const blobs = [
      { dx: 0, dy: 0, br: r * 0.68, col: '#14532d' },
      { dx: -side * r * 0.36, dy: r * 0.12, br: r * 0.54, col: '#166534' },
      { dx: side * r * 0.28, dy: r * 0.2, br: r * 0.5, col: '#0f3d21' },
      { dx: -side * r * 0.14, dy: -r * 0.28, br: r * 0.44, col: '#15803d' },
    ];
    for (const b of blobs) {
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.arc(cx + b.dx, cy + b.dy, b.br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlighted tropical leaves around edge
    ctx.fillStyle = '#22c55e';
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * Math.PI - Math.PI * 0.85;
      const lx = cx + Math.cos(a) * r * 0.62;
      const ly = cy + Math.sin(a) * r * 0.45;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.22, r * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawHangingVines(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    const vineXs = [0.07, 0.16, 0.84, 0.93];
    for (let i = 0; i < vineXs.length; i++) {
      const vx = w * vineXs[i];
      const len = h * (0.18 + (i % 2) * 0.08);
      const sway = this.reducedMotion ? 0 : Math.sin(this.time * 1.4 + i * 1.7) * 14;

      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(vx, -5);
      ctx.quadraticCurveTo(vx + sway * 0.5, len * 0.5, vx + sway, len);
      ctx.stroke();

      // Leaves along the vine
      ctx.fillStyle = '#22c55e';
      for (let j = 1; j <= 4; j++) {
        const t = j / 4;
        const lx = vx + sway * t * t;
        const ly = len * t;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((j % 2 === 0 ? 1 : -1) * 0.65);
        ctx.beginPath();
        ctx.ellipse(8, 0, 10, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'leaf') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}
