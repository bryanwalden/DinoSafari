import type { Dinosaur, VisualConfig } from '../data/dinosaurs';

export type DinoMood = 'idle' | 'happy' | 'shy' | 'eating' | 'roaring' | 'dancing';

export interface DrawDinosaurOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  time: number;
  mood?: DinoMood;
  silhouetteOnly?: boolean;
  rimLight?: boolean;
  reducedMotion?: boolean;
}

const VIRTUAL_W = 440;
const VIRTUAL_H = 320;
const GROUND_Y = 112;

let scratchCanvas: HTMLCanvasElement | null = null;

function getScratchCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!scratchCanvas) {
    scratchCanvas = document.createElement('canvas');
  }
  const targetW = Math.max(1, Math.ceil(w));
  const targetH = Math.max(1, Math.ceil(h));
  if (scratchCanvas.width !== targetW || scratchCanvas.height !== targetH) {
    scratchCanvas.width = targetW;
    scratchCanvas.height = targetH;
  }
  return scratchCanvas;
}

function darkenHex(hex: string, amount = 0.28): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `rgb(${r}, ${g}, ${b})`;
}

function lightenHex(hex: string, amount = 0.25): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.round(((num >> 16) & 255) + (255 - ((num >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 255) + (255 - ((num >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((num & 255) + (255 - (num & 255)) * amount));
  return `rgb(${r}, ${g}, ${b})`;
}

interface PoseState {
  breath: number;
  tailSway: number;
  headBob: number;
  headTilt: number;
  bodyBounceY: number;
  crouchY: number;
  blink: boolean;
  jawOpen: number;
  bodyRock: number;
  bodyLeanX: number;
}

function computePose(time: number, mood: DinoMood, reducedMotion: boolean): PoseState {
  if (reducedMotion) {
    return {
      breath: 0,
      tailSway: 0,
      headBob: mood === 'happy' ? -4 : mood === 'eating' ? 10 : mood === 'roaring' ? -8 : 0,
      headTilt: mood === 'shy' ? -0.14 : mood === 'eating' ? 0.14 : mood === 'roaring' ? -0.16 : 0,
      bodyBounceY: mood === 'happy' ? -6 : mood === 'dancing' ? -8 : 0,
      crouchY: mood === 'shy' ? 14 : 0,
      blink: false,
      jawOpen: mood === 'happy' ? 0.16 : mood === 'roaring' ? 0.88 : mood === 'eating' ? 0.45 : 0,
      bodyRock: 0,
      bodyLeanX: mood === 'eating' ? 8 : mood === 'roaring' ? -6 : 0,
    };
  }
  const breath = Math.sin(time * 2.3);
  const tailSway = Math.sin(time * 2.1);
  const blinkCycle = time % 3.8;
  const blink = blinkCycle > 3.62 && blinkCycle < 3.76;

  let headBob = Math.sin(time * 2.3 - 0.6) * 2.8;
  let headTilt = Math.sin(time * 1.4) * 0.03;
  let bodyBounceY = 0;
  let crouchY = 0;
  let jawOpen = 0;
  let bodyRock = 0;
  let bodyLeanX = 0;
  let finalTailSway = tailSway;

  if (mood === 'happy') {
    bodyBounceY = -Math.abs(Math.sin(time * 7.5)) * 14;
    headBob = Math.sin(time * 9.0) * 6;
    headTilt = Math.sin(time * 6.5) * 0.08;
    jawOpen = 0.12 + Math.abs(Math.sin(time * 7.5)) * 0.14;
  } else if (mood === 'shy') {
    crouchY = 16 + Math.sin(time * 3.5) * 3;
    headTilt = -0.18 + Math.sin(time * 2.8) * 0.05;
    headBob = 6;
  } else if (mood === 'eating') {
    const chomp = Math.sin(time * 10.5);
    bodyLeanX = 12 + Math.sin(time * 5.25) * 4;
    bodyRock = 0.055 + Math.sin(time * 5.25) * 0.035;
    headBob = 14 + chomp * 8;
    headTilt = 0.22 + chomp * 0.14;
    jawOpen = Math.max(0.05, 0.36 + chomp * 0.42);
    finalTailSway = Math.sin(time * 6.5) * 1.4;
    bodyBounceY = -Math.abs(Math.sin(time * 5.25)) * 4;
  } else if (mood === 'roaring') {
    const shake = Math.sin(time * 28);
    bodyLeanX = -8 + shake * 1.5;
    bodyRock = -0.075 + Math.sin(time * 7) * 0.015;
    headBob = -10 + shake * 2.5;
    headTilt = -0.22 + Math.sin(time * 9) * 0.04;
    jawOpen = 0.85 + Math.abs(Math.sin(time * 18)) * 0.18;
    bodyBounceY = -5 + Math.sin(time * 14) * 2;
    finalTailSway = Math.sin(time * 8) * 1.6;
  } else if (mood === 'dancing') {
    // Synced to ~120 BPM groove (2 beats per second)
    const beat = time * Math.PI * 4;
    bodyBounceY = -Math.abs(Math.sin(beat)) * 18;
    bodyRock = Math.sin(beat * 0.5) * 0.075;
    bodyLeanX = Math.sin(beat * 0.5) * 7;
    headBob = Math.sin(beat) * 7 - 2;
    headTilt = Math.sin(beat * 0.5 + 0.4) * 0.12;
    finalTailSway = Math.sin(beat * 0.5) * 2.1;
    jawOpen = 0.12 + Math.max(0, Math.sin(beat)) * 0.18;
  }

  return {
    breath,
    tailSway: finalTailSway,
    headBob,
    headTilt,
    bodyBounceY,
    crouchY,
    blink,
    jawOpen,
    bodyRock,
    bodyLeanX,
  };
}

/**
 * Draws a dinosaur centered inside the target box (x, y, width, height)
 * using normalized coordinates so both main stage and thumbnails stay identical.
 */
export function drawDinosaur(
  ctx: CanvasRenderingContext2D,
  dino: Dinosaur,
  options: DrawDinosaurOptions
): void {
  const {
    x,
    y,
    width,
    height,
    time,
    mood = 'idle',
    silhouetteOnly = false,
    rimLight = true,
    reducedMotion = false,
  } = options;

  const pose = computePose(time, mood, reducedMotion);

  // Use offscreen scratch buffer when rimLight or silhouetteOnly is needed so the
  // entire creature gets a clean unified silhouette or rim glow without internal seams.
  const pad = 28;
  const offW = Math.max(64, Math.ceil(width + pad * 2));
  const offH = Math.max(64, Math.ceil(height + pad * 2));
  const scratch = getScratchCanvas(offW, offH);

  if (!scratch) {
    renderToContext(ctx, dino, x, y, width, height, pose, silhouetteOnly);
    return;
  }

  const sctx = scratch.getContext('2d');
  if (!sctx) {
    renderToContext(ctx, dino, x, y, width, height, pose, silhouetteOnly);
    return;
  }

  sctx.save();
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, offW, offH);
  renderToContext(sctx, dino, pad, pad, width, height, pose, silhouetteOnly);

  if (silhouetteOnly) {
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#071c14';
    sctx.fillRect(0, 0, offW, offH);
  }
  sctx.restore();

  // Draw ground contact shadow first on target canvas (when not silhouetteOnly)
  if (!silhouetteOnly) {
    const scale = Math.min(width / VIRTUAL_W, height / VIRTUAL_H) * dino.visualConfig.scale;
    const cx = x + width * 0.5;
    const groundScreenY = y + height * 0.5 + GROUND_Y * scale;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 18, 12, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      cx,
      groundScreenY + 4 * scale,
      125 * scale * (1 - Math.abs(pose.bodyBounceY) * 0.01),
      15 * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  if (silhouetteOnly) {
    ctx.shadowColor = 'rgba(74, 222, 128, 0.34)';
    ctx.shadowBlur = 5;
  } else if (rimLight) {
    ctx.shadowColor = 'rgba(253, 224, 71, 0.62)';
    ctx.shadowBlur = 16;
  }
  ctx.drawImage(scratch, x - pad, y - pad, offW, offH);
  ctx.restore();
}

function renderToContext(
  ctx: CanvasRenderingContext2D,
  dino: Dinosaur,
  x: number,
  y: number,
  width: number,
  height: number,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const cfg = dino.visualConfig;
  const fitScale = Math.min(width / VIRTUAL_W, height / VIRTUAL_H);
  // Keep small dinos readable while preserving clear size cues
  const totalScale = fitScale * (0.76 + (cfg.scale - 0.62) * 0.62);

  ctx.save();
  ctx.translate(
    x + width * 0.5 + pose.bodyLeanX,
    y + height * 0.52 + pose.bodyBounceY + pose.crouchY
  );
  if (pose.bodyRock !== 0) {
    ctx.rotate(pose.bodyRock);
  }
  ctx.scale(totalScale, totalScale);

  switch (cfg.bodyPlan) {
    case 'sauropod':
      drawSauropod(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'ceratopsian':
      drawCeratopsian(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'stegosaur':
      drawStegosaur(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'ankylosaur':
      drawAnkylosaur(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'pachycephalosaur':
      drawPachycephalosaur(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'hadrosaur':
      drawHadrosaur(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'potbelly':
      drawPotbelly(ctx, cfg, pose, silhouetteOnly);
      break;
    case 'theropod':
    default:
      drawTheropod(ctx, cfg, pose, silhouetteOnly);
      break;
  }

  ctx.restore();
}

// ============================================================================
// SHARED HELPERS: SKIN PATTERNS, EYES, LEGS, ARMS, TAILS
// ============================================================================

function paintSkinPattern(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number
): void {
  ctx.save();
  ctx.fillStyle = cfg.secondaryColor;
  ctx.strokeStyle = cfg.secondaryColor;
  ctx.globalAlpha = 0.45;

  if (cfg.pattern === 'stripes') {
    const step = 22;
    for (let sx = xMin + 10; sx < xMax - 8; sx += step) {
      ctx.beginPath();
      ctx.moveTo(sx, yMin);
      ctx.quadraticCurveTo(sx + 8, (yMin + yMax) * 0.5, sx - 2, yMax - 6);
      ctx.quadraticCurveTo(sx - 9, (yMin + yMax) * 0.5, sx - 8, yMin);
      ctx.closePath();
      ctx.fill();
    }
  } else if (cfg.pattern === 'bands') {
    const step = 28;
    for (let sx = xMin + 12; sx < xMax - 10; sx += step) {
      ctx.beginPath();
      ctx.roundRect(sx, yMin - 4, 11, (yMax - yMin) * 0.72, 5);
      ctx.fill();
    }
  } else if (cfg.pattern === 'spots') {
    let idx = 0;
    for (let sx = xMin + 14; sx < xMax - 12; sx += 22) {
      for (let sy = yMin + 12; sy < yMax - 14; sy += 20) {
        const r = idx % 2 === 0 ? 6 : 4.2;
        ctx.beginPath();
        ctx.arc(sx + (idx % 3) * 4, sy + (idx % 2) * 3, r, 0, Math.PI * 2);
        ctx.fill();
        idx++;
      }
    }
  } else if (cfg.pattern === 'mottled') {
    for (let i = 0; i < 9; i++) {
      const mx = xMin + ((i * 37) % Math.max(30, xMax - xMin));
      const my = yMin + ((i * 23) % Math.max(24, yMax - yMin - 10));
      ctx.beginPath();
      ctx.ellipse(mx, my, 12, 7, (i % 3) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (cfg.pattern === 'feather_streaks') {
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let sx = xMin + 10; sx < xMax - 8; sx += 14) {
      for (let sy = yMin + 8; sy < yMax - 12; sy += 14) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 11, sy + 5);
        ctx.stroke();
      }
    }
  } else if (cfg.pattern === 'armor_rows') {
    ctx.fillStyle = cfg.accentColor;
    ctx.globalAlpha = 0.55;
    for (let sx = xMin + 12; sx < xMax - 10; sx += 20) {
      for (let sy = yMin + 12; sy < yMax - 16; sy += 18) {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 6, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  radius: number,
  irisColor: string,
  blink: boolean
): void {
  ctx.save();
  if (blink) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - radius, ey);
    ctx.lineTo(ex + radius, ey);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(ex, ey, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = irisColor;
  ctx.beginPath();
  ctx.arc(ex + radius * 0.12, ey, radius * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.arc(ex + radius * 0.16, ey, radius * 0.42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex - radius * 0.15, ey - radius * 0.25, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBipedalLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  groundY: number,
  color: string,
  thighW: number,
  footClaw: VisualConfig['footClaw'],
  slender = false
): void {
  const kneeX = hipX + (slender ? 10 : 14);
  const kneeY = hipY + (groundY - hipY) * 0.42;
  const ankleX = hipX - (slender ? 8 : 6);
  const ankleY = hipY + (groundY - hipY) * 0.78;
  const footY = groundY;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = darkenHex(color, 0.35);
  ctx.lineWidth = 1.6;

  // Muscular thigh to ankle
  ctx.beginPath();
  ctx.moveTo(hipX - thighW * 0.55, hipY);
  ctx.quadraticCurveTo(hipX + thighW * 0.65, hipY - 4, kneeX + thighW * 0.28, kneeY);
  ctx.lineTo(ankleX + (slender ? 6 : 9), ankleY);
  ctx.lineTo(ankleX + (slender ? 20 : 25), footY - 4);
  ctx.lineTo(ankleX + (slender ? 24 : 30), footY);
  ctx.lineTo(ankleX - 8, footY);
  ctx.lineTo(ankleX - 5, ankleY);
  ctx.quadraticCurveTo(hipX - thighW * 0.65, kneeY + 6, hipX - thighW * 0.55, hipY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Raised raptor sickle claw
  if (footClaw === 'sickle' || footClaw === 'mega_sickle') {
    const clawScale = footClaw === 'mega_sickle' ? 1.55 : 1.05;
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(ankleX + 10, footY - 6);
    ctx.quadraticCurveTo(
      ankleX + 18 * clawScale,
      footY - 26 * clawScale,
      ankleX + 27 * clawScale,
      footY - 12 * clawScale
    );
    ctx.quadraticCurveTo(
      ankleX + 17 * clawScale,
      footY - 14 * clawScale,
      ankleX + 13,
      footY - 2
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawQuadrupedLeg(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  groundY: number,
  width: number,
  color: string,
  kneeCurve = 6
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = darkenHex(color, 0.35);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(topX - width * 0.5, topY);
  ctx.quadraticCurveTo(topX + width * 0.55, topY, topX + width * 0.45 + kneeCurve, (topY + groundY) * 0.55);
  ctx.lineTo(topX + width * 0.36, groundY - 4);
  ctx.quadraticCurveTo(topX + width * 0.55, groundY, topX + width * 0.3, groundY);
  ctx.lineTo(topX - width * 0.35, groundY);
  ctx.quadraticCurveTo(topX - width * 0.48, (topY + groundY) * 0.55, topX - width * 0.5, topY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawTheropodArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  cfg: VisualConfig,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = darkenHex(color, 0.35);
  ctx.lineWidth = 1.5;

  if (cfg.armStyle === 'tiny_two') {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 13, sy + 10);
    ctx.lineTo(sx + 19, sy + 13);
    ctx.lineTo(sx + 16, sy + 17);
    ctx.lineTo(sx + 9, sy + 14);
    ctx.lineTo(sx - 3, sy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 2 tiny claws
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + 18, sy + 13);
    ctx.lineTo(sx + 23, sy + 16);
    ctx.moveTo(sx + 16, sy + 16);
    ctx.lineTo(sx + 20, sy + 20);
    ctx.stroke();
  } else if (cfg.armStyle === 'raptor_feathered') {
    // Wing-like feathered arm
    ctx.beginPath();
    ctx.moveTo(sx, sy - 3);
    ctx.lineTo(sx + 28, sy + 14);
    ctx.lineTo(sx + 38, sy + 8);
    ctx.lineTo(sx + 24, sy + 26);
    ctx.quadraticCurveTo(sx + 8, sy + 24, sx - 4, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wing feather accent
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + 12, sy + 12);
    ctx.lineTo(sx + 22, sy + 23);
    ctx.moveTo(sx + 18, sy + 10);
    ctx.lineTo(sx + 29, sy + 19);
    ctx.stroke();
  } else if (cfg.armStyle === 'big_thumb_claw') {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 22, sy + 16);
    ctx.lineTo(sx + 36, sy + 14);
    ctx.lineTo(sx + 34, sy + 22);
    ctx.lineTo(sx + 16, sy + 24);
    ctx.lineTo(sx - 4, sy + 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Oversized curved thumb claw (Baryonyx hallmark)
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.beginPath();
    ctx.moveTo(sx + 33, sy + 14);
    ctx.quadraticCurveTo(sx + 54, sy + 8, sx + 48, sy + 32);
    ctx.quadraticCurveTo(sx + 44, sy + 18, sx + 32, sy + 21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cfg.armStyle === 'slender_runner') {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 18, sy + 16);
    ctx.lineTo(sx + 30, sy + 24);
    ctx.lineTo(sx + 26, sy + 28);
    ctx.lineTo(sx + 12, sy + 20);
    ctx.lineTo(sx - 3, sy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // medium_three
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 18, sy + 14);
    ctx.lineTo(sx + 29, sy + 17);
    ctx.lineTo(sx + 26, sy + 23);
    ctx.lineTo(sx + 13, sy + 20);
    ctx.lineTo(sx - 4, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.6;
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(sx + 27, sy + 17 + c * 2.5);
      ctx.lineTo(sx + 35, sy + 20 + c * 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ============================================================================
// 1. THEROPOD TEMPLATE (Carnivores + Concavenator + Cryolophosaurus + Gallimimus + Oviraptor)
// ============================================================================

function drawTheropod(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const slender = cfg.bodyBulk === 'slender';
  const heavy = cfg.bodyBulk === 'heavy';
  const hipX = -14;
  const hipY = 14 + pose.breath * 1.4;
  const shoulderX = 46;
  const shoulderY = slender ? 4 : 0 + pose.breath * 1.6;
  const torsoH = slender ? 28 : heavy ? 46 : 36;
  const thighW = slender ? 20 : heavy ? 34 : 26;

  // Neck & Head coordinates
  let neckLen = 34;
  let neckRise = 36;
  if (cfg.neckStyle === 'long') {
    neckLen = 46;
    neckRise = 50;
  } else if (cfg.neckStyle === 'very_long') {
    neckLen = 58;
    neckRise = 68;
  } else if (cfg.neckStyle === 'thick') {
    neckLen = 28;
    neckRise = 26;
  }

  const headX = shoulderX + neckLen;
  const headY = shoulderY - neckRise + pose.headBob;

  // Far leg & far arm
  drawBipedalLeg(ctx, hipX + 10, hipY + 8, GROUND_Y, darkenHex(cfg.primaryColor, 0.34), thighW * 0.9, 'normal', slender);
  drawTheropodArm(ctx, shoulderX + 6, shoulderY + 12, cfg, darkenHex(cfg.primaryColor, 0.34));

  // Tail
  const tailLen = cfg.tailStyle === 'whip_extra_long' ? 185 : cfg.tailStyle === 'stiff_long' ? 165 : 148;
  const tailTipY = hipY - 12 + pose.tailSway * (cfg.tailStyle === 'stiff_long' ? 3 : 8);
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 10, hipY - torsoH * 0.42);
  ctx.quadraticCurveTo(hipX - tailLen * 0.48, hipY - 18 + pose.tailSway * 3, hipX - tailLen, tailTipY);
  ctx.quadraticCurveTo(hipX - tailLen * 0.45, hipY + 4 + pose.tailSway * 3, hipX + 10, hipY + torsoH * 0.32);
  ctx.closePath();
  ctx.fill();

  // Feathered tail fan, ribbon feathers, or striped fluffy tail
  if (cfg.tailStyle === 'feathered_fan') {
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(hipX - tailLen + 26, tailTipY - 2);
    ctx.quadraticCurveTo(hipX - tailLen - 16, tailTipY - 18, hipX - tailLen - 22, tailTipY);
    ctx.quadraticCurveTo(hipX - tailLen - 12, tailTipY + 18, hipX - tailLen + 26, tailTipY + 4);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.tailStyle === 'ribbon_feathers') {
    // Epidexipteryx 4 long flowing ribbon tail feathers
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (let r = 0; r < 4; r++) {
      const yOff = (r - 1.5) * 9;
      ctx.beginPath();
      ctx.moveTo(hipX - tailLen + 28, tailTipY);
      ctx.quadraticCurveTo(
        hipX - tailLen - 16,
        tailTipY + yOff * 0.6 + pose.tailSway * 5,
        hipX - tailLen - 52,
        tailTipY + yOff * 1.4 - pose.tailSway * 7
      );
      ctx.stroke();
    }
  } else if (cfg.tailStyle === 'striped_fluffy_tail' && !silhouetteOnly) {
    // Sinosauropteryx ginger-and-white banded fluffy tail
    for (let b = 0; b < 6; b++) {
      const bx = hipX - 24 - b * 20;
      const by = hipY - 5 + pose.tailSway * 3;
      ctx.fillStyle = b % 2 === 0 ? cfg.accentColor : cfg.secondaryColor;
      ctx.beginPath();
      ctx.ellipse(bx, by, 7, 10 - b * 0.8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Back Sail / Hip Fin / Spine Ridge / Gliding Wings (behind torso edge)
  if (cfg.backFeature === 'semicircular_sail') {
    // Spinosaurus giant semicircular sail
    ctx.save();
    const sailGrad = ctx.createLinearGradient(0, -105, 0, 12);
    sailGrad.addColorStop(0, cfg.accentColor);
    sailGrad.addColorStop(1, cfg.primaryColor);
    ctx.fillStyle = sailGrad;
    ctx.beginPath();
    ctx.moveTo(hipX - 24, hipY - torsoH * 0.35);
    ctx.bezierCurveTo(hipX - 18, -112, shoulderX + 12, -108, shoulderX + 18, shoulderY - torsoH * 0.38);
    ctx.closePath();
    ctx.fill();
    // Sail spine ribs
    if (!silhouetteOnly) {
      ctx.strokeStyle = darkenHex(cfg.primaryColor, 0.38);
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const t = (i + 1) / 10;
        const bx = hipX - 20 + t * (shoulderX + 34 - hipX);
        const topY = -92 + Math.abs(t - 0.5) * 85;
        ctx.beginPath();
        ctx.moveTo(bx, hipY - 14);
        ctx.lineTo(bx - 2, topY);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (cfg.backFeature === 'low_back_sail') {
    // Suchomimus low elongated sail over back and hips
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(hipX - 36, hipY - torsoH * 0.32);
    ctx.quadraticCurveTo((hipX + shoulderX) * 0.45, -46, shoulderX + 10, shoulderY - torsoH * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (cfg.backFeature === 'high_spine_ridge') {
    // Acrocanthosaurus tall neural-spine ridge down neck, back, and tail
    ctx.save();
    ctx.fillStyle = darkenHex(cfg.accentColor, 0.12);
    ctx.beginPath();
    ctx.moveTo(hipX - 58, hipY - 14);
    ctx.quadraticCurveTo(hipX - 6, hipY - torsoH * 0.96, shoulderX + 12, shoulderY - torsoH * 0.85);
    ctx.lineTo(headX - 18, headY - 8);
    ctx.lineTo(shoulderX + 6, shoulderY - torsoH * 0.36);
    ctx.lineTo(hipX - 10, hipY - torsoH * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (cfg.backFeature === 'shark_fin_hip') {
    // Concavenator narrow shark-fin hump over hips
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(hipX - 18, hipY - torsoH * 0.32);
    ctx.lineTo(hipX + 2, hipY - torsoH * 0.32 - 46);
    ctx.lineTo(hipX + 18, hipY - torsoH * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (cfg.backFeature === 'four_wings') {
    // Microraptor / Archaeopteryx feathered wing & leg-wing spread
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY - 8);
    ctx.quadraticCurveTo(shoulderX - 24, shoulderY - 48, hipX - 6, hipY - 12);
    ctx.lineTo(shoulderX + 6, shoulderY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (cfg.backFeature === 'bat_wings') {
    // Yi leathery bat-like gliding wing membrane
    ctx.save();
    ctx.fillStyle = darkenHex(cfg.accentColor, 0.25);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 12, shoulderY + 6);
    ctx.lineTo(shoulderX + 38, shoulderY - 26);
    ctx.quadraticCurveTo(shoulderX + 16, shoulderY + 28, hipX - 4, hipY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Main Torso + Neck
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hipX - 10, hipY - torsoH * 0.45);
  ctx.quadraticCurveTo((hipX + shoulderX) * 0.5, Math.min(hipY, shoulderY) - torsoH * 0.62, shoulderX + 6, shoulderY - torsoH * 0.42);
  ctx.quadraticCurveTo(shoulderX + neckLen * 0.45, shoulderY - neckRise * 0.55, headX - 6, headY - 8);
  ctx.lineTo(headX + 4, headY + 12);
  ctx.quadraticCurveTo(shoulderX + neckLen * 0.55, shoulderY - neckRise * 0.25 + 14, shoulderX + 14, shoulderY + torsoH * 0.48);
  ctx.quadraticCurveTo((hipX + shoulderX) * 0.5, hipY + torsoH * 0.58, hipX - 8, hipY + torsoH * 0.42);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, headY - 20, 0, hipY + torsoH);
  bodyGrad.addColorStop(0, lightenHex(cfg.primaryColor, 0.14));
  bodyGrad.addColorStop(0.7, cfg.primaryColor);
  bodyGrad.addColorStop(1, darkenHex(cfg.primaryColor, 0.18));
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    // Belly shading
    ctx.fillStyle = cfg.bellyColor;
    ctx.beginPath();
    ctx.ellipse((hipX + shoulderX) * 0.5 + 8, hipY + torsoH * 0.38, 46, torsoH * 0.35, -0.08, 0, Math.PI * 2);
    ctx.fill();
    paintSkinPattern(ctx, cfg, hipX - 18, shoulderX + 24, shoulderY - torsoH * 0.6, hipY + torsoH * 0.5);
    ctx.restore();
  }
  ctx.restore();

  // Head + Skull features
  drawTheropodHead(ctx, headX, headY, cfg, pose, silhouetteOnly);

  // Near leg & near arm
  drawBipedalLeg(ctx, hipX - 4, hipY + 12, GROUND_Y, cfg.primaryColor, thighW, cfg.footClaw, slender);
  drawTheropodArm(ctx, shoulderX - 2, shoulderY + 15, cfg, cfg.primaryColor);
}

function drawTheropodHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(pose.headTilt);

  let snoutLen = 46;
  let skullH = 24;
  if (cfg.headStyle === 'boxy') {
    snoutLen = 58;
    skullH = 34;
  } else if (cfg.headStyle === 'croc') {
    snoutLen = 68;
    skullH = 20;
  } else if (cfg.headStyle === 'elongated') {
    snoutLen = 56;
    skullH = 26;
  } else if (cfg.headStyle === 'small_blunt') {
    snoutLen = 36;
    skullH = 26;
  } else if (cfg.headStyle === 'narrow') {
    snoutLen = 42;
    skullH = 18;
  } else if (cfg.headStyle === 'ostrich_beak') {
    snoutLen = 36;
    skullH = 15;
  } else if (cfg.headStyle === 'parrot_beak') {
    snoutLen = 28;
    skullH = 22;
  }

  // Head Features behind/on top of skull
  if (cfg.headFeature === 'twin_rounded_crests') {
    // Dilophosaurus paired parallel rounded crests (far crest + near crest)
    ctx.fillStyle = darkenHex(cfg.accentColor, 0.28);
    ctx.beginPath();
    ctx.moveTo(-1, -skullH * 0.48);
    ctx.bezierCurveTo(2, -skullH * 0.48 - 25, snoutLen * 0.7, -skullH * 0.48 - 23, snoutLen * 0.77, -skullH * 0.36);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(-6, -skullH * 0.44);
    ctx.bezierCurveTo(-4, -skullH * 0.44 - 23, snoutLen * 0.64, -skullH * 0.44 - 21, snoutLen * 0.71, -skullH * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = darkenHex(cfg.accentColor, 0.35);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (!silhouetteOnly) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(4, -skullH * 0.56);
      ctx.quadraticCurveTo(snoutLen * 0.36, -skullH * 0.44 - 16, snoutLen * 0.6, -skullH * 0.42);
      ctx.stroke();
    }
  } else if (cfg.backFeature === 'feathered' && cfg.headFeature === 'none') {
    // Subtle swept-back feather head plume for feathered raptors
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(-8, -skullH * 0.44);
    ctx.lineTo(-22, -skullH * 0.68);
    ctx.lineTo(-10, -skullH * 0.32);
    ctx.lineTo(-20, -skullH * 0.45);
    ctx.lineTo(-8, -skullH * 0.22);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'pompadour_crest') {
    // Cryolophosaurus forward-curled fan crest
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(2, -skullH * 0.45);
    ctx.quadraticCurveTo(10, -skullH * 0.45 - 26, 28, -skullH * 0.45 - 16);
    ctx.quadraticCurveTo(18, -skullH * 0.45 - 6, 14, -skullH * 0.42);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'parrot_crest' || cfg.headFeature === 'cassowary_crest') {
    // Oviraptor / Citipati / Gigantoraptor / Anzu rounded or tall cassowary crest
    const hBoost = cfg.headFeature === 'cassowary_crest' ? 36 : 24;
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(-8, -skullH * 0.35);
    ctx.quadraticCurveTo(6, -skullH * 0.45 - hBoost, 26, -skullH * 0.25);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'single_snout_crest') {
    // Monolophosaurus single hollow crest along snout
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(2, -skullH * 0.45);
    ctx.lineTo(8, -skullH * 0.45 - 18);
    ctx.lineTo(snoutLen * 0.78, -skullH * 0.38 - 12);
    ctx.lineTo(snoutLen * 0.84, -skullH * 0.34);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'single_skull_horn') {
    // Majungasaurus single rounded horn bump atop skull
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, -skullH * 0.45);
    ctx.quadraticCurveTo(4, -skullH * 0.45 - 15, 11, -skullH * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cfg.headFeature === 'bull_horns') {
    // Carnotaurus prominent bull horns
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -skullH * 0.45);
    ctx.quadraticCurveTo(-8, -skullH * 0.45 - 22, -16, -skullH * 0.45 - 18);
    ctx.quadraticCurveTo(-4, -skullH * 0.45 - 6, 8, -skullH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, -skullH * 0.45);
    ctx.quadraticCurveTo(10, -skullH * 0.45 - 23, 2, -skullH * 0.45 - 20);
    ctx.quadraticCurveTo(12, -skullH * 0.45 - 8, 14, -skullH * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cfg.headFeature === 'nose_and_brow_horns') {
    // Ceratosaurus large nose horn + brow horns
    ctx.fillStyle = cfg.accentColor;
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    // Nose horn
    ctx.beginPath();
    ctx.moveTo(snoutLen * 0.56, -skullH * 0.32);
    ctx.lineTo(snoutLen * 0.72, -skullH * 0.32 - 19);
    ctx.lineTo(snoutLen * 0.82, -skullH * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Brow horn
    ctx.beginPath();
    ctx.moveTo(2, -skullH * 0.45);
    ctx.lineTo(6, -skullH * 0.45 - 10);
    ctx.lineTo(13, -skullH * 0.42);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'brow_ridges') {
    // Allosaurus short brow horns/ridges
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(0, -skullH * 0.46);
    ctx.lineTo(8, -skullH * 0.46 - 8);
    ctx.lineTo(18, -skullH * 0.42);
    ctx.closePath();
    ctx.fill();
  }

  // Upper Skull
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-14, -skullH * 0.2);
  ctx.quadraticCurveTo(-12, -skullH * 0.58, 12, -skullH * 0.52);
  if (cfg.headStyle === 'parrot_beak') {
    ctx.quadraticCurveTo(snoutLen + 4, -skullH * 0.45, snoutLen, 4);
    ctx.quadraticCurveTo(snoutLen - 8, 8, 6, 4);
  } else if (cfg.headStyle === 'croc') {
    ctx.lineTo(snoutLen * 0.75, -skullH * 0.3);
    ctx.quadraticCurveTo(snoutLen + 4, -4, snoutLen, 6);
    ctx.lineTo(6, 4);
  } else {
    ctx.lineTo(snoutLen * 0.88, -skullH * 0.36);
    ctx.quadraticCurveTo(snoutLen + 3, -skullH * 0.15, snoutLen, 5);
    ctx.lineTo(6, 4);
  }
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();

  // Ridged snout for Giganotosaurus
  if (!silhouetteOnly && cfg.headFeature === 'ridged_snout') {
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(14, -skullH * 0.46);
    ctx.lineTo(snoutLen * 0.85, -skullH * 0.34);
    ctx.stroke();
  }

  // Lower Jaw (opens joyfully when happy!)
  ctx.save();
  ctx.translate(-6, 8);
  ctx.rotate(pose.jawOpen);
  ctx.fillStyle = darkenHex(cfg.primaryColor, 0.12);
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.lineTo(snoutLen + 2, 0);
  ctx.quadraticCurveTo(snoutLen, 7, snoutLen - 10, 7);
  ctx.lineTo(-4, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Teeth for meat-eaters (not toothless beaks)
  if (
    !silhouetteOnly &&
    cfg.headStyle !== 'ostrich_beak' &&
    cfg.headStyle !== 'parrot_beak'
  ) {
    ctx.fillStyle = '#fefce8';
    const toothCount = cfg.headStyle === 'croc' ? 7 : 5;
    for (let i = 0; i < toothCount; i++) {
      const tx = 14 + (i * (snoutLen - 20)) / toothCount;
      ctx.beginPath();
      ctx.moveTo(tx, 4);
      ctx.lineTo(tx + 2.5, 9.5);
      ctx.lineTo(tx + 5, 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Buck teeth for Incisivosaurus
  if (!silhouetteOnly && cfg.headFeature === 'buck_teeth') {
    ctx.fillStyle = '#fefce8';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(snoutLen - 10, 4, 6, 9, 2);
    ctx.fill();
    ctx.stroke();
  }

  if (!silhouetteOnly) {
    drawEye(ctx, 5, -skullH * 0.2, 4.4, cfg.accentColor, pose.blink);
  }
  ctx.restore();
}

// ============================================================================
// 2. SAUROPOD TEMPLATE
// ============================================================================

function drawSauropod(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const tallFront = cfg.armStyle === 'quadruped_tall_front';
  const massive = cfg.bodyBulk === 'massive';
  const compact = cfg.bodyBulk === 'compact';

  const hipX = -38;
  const hipY = compact ? 36 : massive ? 16 : 24;
  const shoulderX = compact ? 34 : massive ? 46 : 42;
  const shoulderY = tallFront ? 2 : compact ? 34 : massive ? 12 : 22;
  const legW = massive ? 30 : compact ? 20 : 24;

  // Far legs
  drawQuadrupedLeg(ctx, hipX + 12, hipY + 12, GROUND_Y, legW * 0.9, darkenHex(cfg.primaryColor, 0.34));
  drawQuadrupedLeg(ctx, shoulderX + 12, shoulderY + 10, GROUND_Y, legW * 0.9, darkenHex(cfg.primaryColor, 0.34));

  // Tail
  const tailLen = cfg.tailStyle === 'whip_extra_long' ? 175 : 138;
  const tailTipY = hipY + (cfg.tailStyle === 'whip_extra_long' ? 14 : 6) + pose.tailSway * 7;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 8, hipY - 22);
  ctx.quadraticCurveTo(hipX - tailLen * 0.5, hipY - 12 + pose.tailSway * 3, hipX - tailLen, tailTipY);
  ctx.quadraticCurveTo(hipX - tailLen * 0.45, hipY + 8 + pose.tailSway * 3, hipX + 8, hipY + 16);
  ctx.closePath();
  ctx.fill();

  if (cfg.tailStyle === 'sauropod_club') {
    // Shunosaurus spiked bony tail club
    ctx.fillStyle = darkenHex(cfg.accentColor, 0.15);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(hipX - tailLen - 4, tailTipY, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    for (let sp = -1; sp <= 1; sp += 2) {
      ctx.beginPath();
      ctx.moveTo(hipX - tailLen - 6, tailTipY + sp * 9);
      ctx.lineTo(hipX - tailLen - 10, tailTipY + sp * 22);
      ctx.lineTo(hipX - tailLen + 2, tailTipY + sp * 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  // Neck geometry
  let headX = 115;
  let headY = -65;
  let cp1x = 70;
  let cp1y = shoulderY - 30;
  let cp2x = 95;
  let cp2y = -65;
  let neckWidth = cfg.neckStyle === 'thick' ? 28 : 19;

  if (cfg.neckStyle === 'steep_giraffe') {
    headX = 104;
    headY = -104;
    cp1x = 64;
    cp1y = -32;
    cp2x = 84;
    cp2y = -85;
  } else if (cfg.neckStyle === 'horizontal') {
    headX = 152;
    headY = -4;
    cp1x = 85;
    cp1y = 14;
    cp2x = 124;
    cp2y = -8;
    neckWidth = 17;
  } else if (cfg.neckStyle === 'ultra_long') {
    headX = 174;
    headY = -58;
    cp1x = 94;
    cp1y = 10;
    cp2x = 140;
    cp2y = -52;
    neckWidth = 16;
  } else if (cfg.neckStyle === 'very_long') {
    headX = 136;
    headY = -88;
    cp1x = 76;
    cp1y = -18;
    cp2x = 110;
    cp2y = -78;
    neckWidth = massive ? 24 : 18;
  } else if (cfg.neckStyle === 'short') {
    headX = 106;
    headY = 40;
    cp1x = 64;
    cp1y = 32;
    cp2x = 88;
    cp2y = 42;
    neckWidth = 18;
  } else if (cfg.neckStyle === 'thick') {
    headX = 124;
    headY = -42;
    cp1x = 76;
    cp1y = 6;
    cp2x = 104;
    cp2y = -36;
  } else {
    // medium
    headX = 112;
    headY = -36;
    cp1x = 66;
    cp1y = 4;
    cp2x = 94;
    cp2y = -34;
  }

  headY += pose.headBob;

  // Amargasaurus double neck spikes/sails
  if (cfg.backFeature === 'double_neck_spikes') {
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.strokeStyle = darkenHex(cfg.accentColor, 0.35);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const bx = shoulderX - 18 + t * (headX - shoulderX + 2);
      const by = shoulderY - 12 + t * (headY - shoulderY + 6) - Math.sin(t * Math.PI) * 10;
      const spikeH = 26 + Math.sin(t * Math.PI) * 20;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by);
      ctx.lineTo(bx - 12, by - spikeH);
      ctx.lineTo(bx + 3, by - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Torso + Neck
  const bodyRx = massive ? 64 : compact ? 48 : 54;
  const bodyRy = massive ? 40 : compact ? 28 : 33;
  const cx = (hipX + shoulderX) * 0.5;
  const cy = (hipY + shoulderY) * 0.5 + pose.breath * 1.3;

  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  // Neck path
  ctx.beginPath();
  ctx.moveTo(shoulderX - 12, shoulderY - bodyRy * 0.65);
  ctx.bezierCurveTo(cp1x, cp1y - neckWidth * 0.5, cp2x, cp2y - neckWidth * 0.45, headX - 6, headY - 7);
  ctx.lineTo(headX - 2, headY + 10);
  ctx.bezierCurveTo(cp2x + 4, cp2y + neckWidth * 0.5, cp1x + 8, cp1y + neckWidth * 0.6, shoulderX + 8, shoulderY + bodyRy * 0.65);
  ctx.closePath();
  ctx.fill();

  // Barrel torso
  ctx.beginPath();
  ctx.ellipse(cx, cy, bodyRx, bodyRy, tallFront ? -0.22 : -0.05, 0, Math.PI * 2);
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = cfg.bellyColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy + bodyRy * 0.58, bodyRx * 0.85, bodyRy * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    paintSkinPattern(ctx, cfg, cx - bodyRx, cx + bodyRx, cy - bodyRy, cy + bodyRy);
    ctx.restore();
  }
  ctx.restore();

  // Saltasaurus bony armor studs along back
  if (cfg.backFeature === 'armor_studs') {
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.strokeStyle = darkenHex(cfg.primaryColor, 0.4);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const sx = cx - bodyRx * 0.72 + i * 14;
      const sy = cy - bodyRy + Math.abs(i - 3) * 3.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Head
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = cfg.primaryColor;

  if (cfg.headStyle === 'domed_crest') {
    // Brachiosaurus tall domed nasal crest
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.quadraticCurveTo(-2, -26, 12, -16);
    ctx.quadraticCurveTo(22, -6, 26, 4);
    ctx.lineTo(20, 10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headStyle === 'wide_vacuum') {
    // Nigersaurus wide flat vacuum muzzle
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.lineTo(14, -7);
    ctx.lineTo(28, 3);
    ctx.lineTo(26, 15);
    ctx.lineTo(10, 15);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.fillStyle = cfg.accentColor;
      ctx.fillRect(20, 4, 7, 10);
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(6, 1, 17, 9, 0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!silhouetteOnly) {
    drawEye(ctx, 4, -2, 3.2, cfg.accentColor, pose.blink);
  }
  ctx.restore();

  // Near legs
  drawQuadrupedLeg(ctx, hipX - 4, hipY + 12, GROUND_Y, legW, cfg.primaryColor);
  drawQuadrupedLeg(ctx, shoulderX - 4, shoulderY + 10, GROUND_Y, legW, cfg.primaryColor);
}

// ============================================================================
// 3. CERATOPSIAN TEMPLATE
// ============================================================================

function drawCeratopsian(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const compact = cfg.bodyBulk === 'compact';
  const hipX = -46;
  const hipY = compact ? 52 : 34;
  const shoulderX = compact ? 22 : 28;
  const shoulderY = compact ? 54 : 38;
  const legW = compact ? 16 : 22;

  // Far legs
  drawQuadrupedLeg(ctx, hipX + 12, hipY + 8, GROUND_Y, legW * 0.9, darkenHex(cfg.primaryColor, 0.34));
  drawQuadrupedLeg(ctx, shoulderX + 12, shoulderY + 8, GROUND_Y, legW * 0.9, darkenHex(cfg.primaryColor, 0.34));

  // Tail
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 4, hipY - 18);
  ctx.quadraticCurveTo(hipX - 55, hipY - 8 + pose.tailSway * 4, hipX - 115, hipY + 16 + pose.tailSway * 6);
  ctx.quadraticCurveTo(hipX - 50, hipY + 14 + pose.tailSway * 4, hipX + 6, hipY + 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Barrel Body
  const cx = (hipX + shoulderX) * 0.5;
  const cy = (hipY + shoulderY) * 0.5 + pose.breath * 1.2;
  const rx = compact ? 46 : 58;
  const ry = compact ? 28 : 38;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0.04, 0, Math.PI * 2);
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = cfg.bellyColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.58, rx * 0.85, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    paintSkinPattern(ctx, cfg, cx - rx, cx + rx, cy - ry, cy + ry);
    ctx.restore();
  }
  ctx.restore();

  // Near legs
  drawQuadrupedLeg(ctx, hipX - 4, hipY + 10, GROUND_Y, legW, cfg.primaryColor);
  drawQuadrupedLeg(ctx, shoulderX - 4, shoulderY + 10, GROUND_Y, legW, cfg.primaryColor);

  // Head + Frill + Horns
  const hx = shoulderX + (compact ? 26 : 38);
  const hy = shoulderY - (compact ? 6 : 12) + pose.headBob;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(pose.headTilt);

  const hf = cfg.headFeature;

  // Frill (drawn behind skull)
  ctx.fillStyle = cfg.primaryColor;
  ctx.strokeStyle = darkenHex(cfg.primaryColor, 0.35);
  ctx.lineWidth = 2;

  if (hf === 'toro_giant_frill') {
    // Enormous elongated frill with 2 bold oval fenestrae
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.bezierCurveTo(-24, -76, -86, -70, -78, -10);
    ctx.lineTo(-8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#0c3024';
      ctx.strokeStyle = cfg.accentColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(-36, -35, 16, 11, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-56, -22, 11, 8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (hf === 'chasmo_heart_frill') {
    // Wide notched heart-shaped frill
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.bezierCurveTo(-10, -64, -52, -62, -48, -34);
    ctx.lineTo(-34, -28);
    ctx.lineTo(-56, -16);
    ctx.quadraticCurveTo(-50, 12, -8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    const frillW = hf === 'proto_frill' ? 34 : 52;
    const frillH = hf === 'proto_frill' ? 32 : 52;
    ctx.beginPath();
    ctx.moveTo(6, -10);
    ctx.bezierCurveTo(-8, -frillH, -frillW - 8, -frillH * 0.85, -frillW, -4);
    ctx.quadraticCurveTo(-frillW * 0.5, 16, -6, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Frill spikes / hooks
  if (hf === 'styraco_crown') {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    const angles = [-2.55, -2.25, -1.95, -1.65, -1.35, -1.05];
    for (const a of angles) {
      const bx = -22 + Math.cos(a) * 28;
      const by = -14 + Math.sin(a) * 30;
      const tx = -22 + Math.cos(a) * 62;
      const ty = -14 + Math.sin(a) * 64;
      ctx.beginPath();
      ctx.moveTo(bx - 4, by + 3);
      ctx.lineTo(tx, ty);
      ctx.lineTo(bx + 5, by - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (hf === 'kosmo_hooks') {
    // 10 forward-curling hooks arching across the top rim of the frill
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const hx0 = -50 + t * 48;
      const hy0 = -32 - Math.sin(t * Math.PI) * 18;
      ctx.beginPath();
      ctx.moveTo(hx0 - 2.4, hy0);
      ctx.quadraticCurveTo(hx0 + 3, hy0 - 13, hx0 + 10, hy0 - 4);
      ctx.quadraticCurveTo(hx0 + 3, hy0 - 5, hx0 + 2.4, hy0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (hf === 'pachyrhino_boss') {
    // Small frill rim horns
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(-42, -40);
    ctx.lineTo(-54, -56);
    ctx.lineTo(-32, -44);
    ctx.closePath();
    ctx.fill();
  } else if (hf === 'devil_frill_horns') {
    // Diabloceratops / Machairoceratops two tall spikes shooting up/forward from top of frill
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-36, -42);
    ctx.quadraticCurveTo(-48, -76, -32, -88);
    ctx.quadraticCurveTo(-30, -64, -24, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-24, -44);
    ctx.quadraticCurveTo(-30, -74, -14, -84);
    ctx.quadraticCurveTo(-16, -62, -14, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'five_point_frill') {
    // Pentaceratops / Regaliceratops crown plates around frill rim
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.3;
    const angles = [-2.5, -2.05, -1.6, -1.15];
    for (const a of angles) {
      const bx = -22 + Math.cos(a) * 28;
      const by = -14 + Math.sin(a) * 30;
      const tx = -22 + Math.cos(a) * 44;
      const ty = -14 + Math.sin(a) * 46;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by + 4);
      ctx.lineTo(tx, ty);
      ctx.lineTo(bx + 5, by - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (hf === 'medusa_side_hooks') {
    // Medusaceratops / Sinoceratops sideways curling snake-hooks
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const hx0 = -50 + t * 44;
      const hy0 = -28 - Math.sin(t * Math.PI) * 18;
      ctx.beginPath();
      ctx.moveTo(hx0 - 3, hy0);
      ctx.quadraticCurveTo(hx0 - 16, hy0 - 12, hx0 - 20, hy0 + 4);
      ctx.quadraticCurveTo(hx0 - 10, hy0 - 3, hx0 + 3, hy0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Skull & Beak
  const snoutPush = cfg.headStyle === 'oversized_snout' ? 12 : 0;
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.quadraticCurveTo(18 + snoutPush, -16, 42 + snoutPush, -2);
  ctx.quadraticCurveTo(48 + snoutPush, 12, 34 + snoutPush, 20);
  ctx.lineTo(14, 16);
  ctx.lineTo(-8, 12);
  ctx.closePath();
  ctx.fill();

  // Sharp parrot-like beak tip
  ctx.fillStyle = darkenHex(cfg.accentColor, 0.2);
  ctx.beginPath();
  ctx.moveTo(32 + snoutPush, 2);
  ctx.quadraticCurveTo(49 + snoutPush, 8, 41 + snoutPush, 22);
  ctx.lineTo(30 + snoutPush, 17);
  ctx.closePath();
  ctx.fill();

  // Facial horns / nasal boss
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;

  if (
    hf === 'tricera_horns' ||
    hf === 'toro_giant_frill' ||
    hf === 'five_point_frill'
  ) {
    // Far brow horn (3/4 perspective) + near brow horn + short nose horn
    ctx.save();
    ctx.fillStyle = '#e7d9b4';
    ctx.beginPath();
    ctx.moveTo(12, -14);
    ctx.quadraticCurveTo(36, -34, 62, -29);
    ctx.quadraticCurveTo(37, -22, 18, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.quadraticCurveTo(32, -32, 58, -28);
    ctx.quadraticCurveTo(32, -20, 12, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(32, -5);
    ctx.lineTo(44, -18);
    ctx.lineTo(40, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'bottle_opener_horn') {
    // Einiosaurus forward-curving bottle-opener nose horn
    ctx.beginPath();
    ctx.moveTo(26, -5);
    ctx.bezierCurveTo(34, -34, 54, -26, 56, -4);
    ctx.bezierCurveTo(46, -18, 36, -16, 36, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'devil_frill_horns' || hf === 'medusa_side_hooks') {
    // Short nose horn + medium brow horn
    ctx.beginPath();
    ctx.moveTo(28, -5);
    ctx.lineTo(42, -24);
    ctx.lineTo(38, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, -12);
    ctx.quadraticCurveTo(24, -26, 40, -20);
    ctx.quadraticCurveTo(22, -16, 12, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'styraco_crown') {
    // Huge single nose horn
    ctx.beginPath();
    ctx.moveTo(28, -5);
    ctx.quadraticCurveTo(42, -38, 48, -48);
    ctx.quadraticCurveTo(46, -24, 38, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'kosmo_hooks') {
    // Twin outward-curved brow horns
    ctx.save();
    ctx.fillStyle = '#e7d9b4';
    ctx.beginPath();
    ctx.moveTo(12, -14);
    ctx.quadraticCurveTo(28, -30, 44, -18);
    ctx.quadraticCurveTo(28, -18, 17, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.quadraticCurveTo(22, -28, 38, -16);
    ctx.quadraticCurveTo(22, -16, 12, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'pachyrhino_boss') {
    // Thick knobby flattened nasal boss (no sharp nose horn!)
    ctx.fillStyle = '#d6c39c';
    ctx.beginPath();
    ctx.roundRect(18, -19, 26, 14, 6);
    ctx.fill();
    ctx.stroke();
  } else if (hf === 'chasmo_heart_frill') {
    // Short brow horns + short nose horn
    ctx.beginPath();
    ctx.moveTo(12, -14);
    ctx.lineTo(25, -24);
    ctx.lineTo(18, -10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -12);
    ctx.lineTo(22, -22);
    ctx.lineTo(14, -8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(30, -4);
    ctx.lineTo(39, -15);
    ctx.lineTo(36, -2);
    ctx.closePath();
    ctx.fill();
  } else if (hf === 'nasuto_bull_horns') {
    // Twin forward-and-up curving bull horns
    ctx.save();
    ctx.fillStyle = '#e7d9b4';
    ctx.beginPath();
    ctx.moveTo(10, -14);
    ctx.bezierCurveTo(34, -26, 62, -18, 70, -35);
    ctx.bezierCurveTo(58, -10, 34, -14, 16, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(4, -12);
    ctx.bezierCurveTo(28, -24, 58, -16, 66, -34);
    ctx.bezierCurveTo(54, -8, 28, -12, 12, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (!silhouetteOnly) {
    drawEye(ctx, 10, -4, 3.8, cfg.accentColor, pose.blink);
  }
  ctx.restore();
}

// ============================================================================
// 4. STEGOSAUR TEMPLATE (Stegosaurus, Kentrosaurus, Miragaia)
// ============================================================================

function drawStegosaur(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const longNeck = cfg.neckStyle === 'very_long'; // Miragaia
  const hipX = -32;
  const hipY = 30;
  const shoulderX = 36;
  const shoulderY = 46;

  // Far legs
  drawQuadrupedLeg(ctx, hipX + 12, hipY + 10, GROUND_Y, 22, darkenHex(cfg.primaryColor, 0.34));
  drawQuadrupedLeg(ctx, shoulderX + 10, shoulderY + 8, GROUND_Y, 18, darkenHex(cfg.primaryColor, 0.34));

  // Tail + 4-spike Thagomizer
  const tailTipX = hipX - 135;
  const tailTipY = hipY + 8 + pose.tailSway * 6;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 8, hipY - 22);
  ctx.quadraticCurveTo(hipX - 64, hipY - 12, tailTipX, tailTipY);
  ctx.quadraticCurveTo(hipX - 62, hipY + 10, hipX + 10, hipY + 14);
  ctx.closePath();
  ctx.fill();

  // Four tail spikes (thagomizer)
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.4;
  const spikes = [
    { bx: tailTipX + 24, by: tailTipY - 2, tx: tailTipX + 12, ty: tailTipY - 30 },
    { bx: tailTipX + 16, by: tailTipY - 1, tx: tailTipX + 2, ty: tailTipY - 27 },
    { bx: tailTipX + 8, by: tailTipY, tx: tailTipX - 12, ty: tailTipY - 24 },
    { bx: tailTipX + 2, by: tailTipY + 2, tx: tailTipX - 18, ty: tailTipY - 16 },
  ];
  for (const s of spikes) {
    ctx.beginPath();
    ctx.moveTo(s.bx - 3, s.by);
    ctx.lineTo(s.tx, s.ty);
    ctx.lineTo(s.bx + 4, s.by + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Plates / Spikes along back and neck (staggered double row for Stegosaurus & Miragaia)
  const neckEndX = longNeck ? 128 : 84;
  const neckEndY = longNeck ? -18 + pose.headBob : 34 + pose.headBob;
  ctx.save();
  const count = longNeck ? 11 : 9;
  const drawPlateRow = (isBackRow: boolean) => {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const px =
        hipX -
        36 +
        t * (neckEndX - hipX + 20) +
        (isBackRow ? 7 : 0);
      const archY = Math.sin(t * Math.PI) * 32;
      const py =
        (t < 0.65
          ? hipY - 14 - archY + pose.breath
          : shoulderY - 10 + ((t - 0.65) / 0.35) * (neckEndY - shoulderY + 10)) +
        (isBackRow ? 3 : 0);

      const isSpike = cfg.backFeature === 'plates_to_spikes' && i < 4;
      ctx.fillStyle = isBackRow ? darkenHex(cfg.accentColor, 0.28) : cfg.accentColor;
      ctx.strokeStyle = darkenHex(cfg.accentColor, 0.42);
      ctx.lineWidth = 1.4;

      if (isSpike) {
        ctx.fillStyle = isBackRow ? '#e7d9b4' : '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(px - 4, py + 4);
        ctx.lineTo(px - 10, py - 34);
        ctx.lineTo(px + 5, py + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (cfg.backFeature === 'flat_rect_plates') {
        // Wuerhosaurus low, broad rectangular plates
        const baseH = 17 + Math.sin(t * Math.PI) * 8;
        const ph = isBackRow ? baseH * 0.88 : baseH;
        const pw = 14;
        ctx.beginPath();
        ctx.roundRect(px - pw * 0.7, py - ph, pw * 1.4, ph + 4, 4);
        ctx.fill();
        ctx.stroke();
      } else if (cfg.backFeature === 'pointed_plates') {
        // Tuojiangosaurus / Chungkingosaurus tall pointed triangular plates
        const baseH = 26 + Math.sin(t * Math.PI) * 16;
        const ph = isBackRow ? baseH * 0.88 : baseH;
        const pw = 10;
        ctx.beginPath();
        ctx.moveTo(px - pw * 0.65, py + 4);
        ctx.lineTo(px, py - ph);
        ctx.lineTo(px + pw * 0.65, py + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const baseH =
          cfg.backFeature === 'kite_plates'
            ? 28 + Math.sin(t * Math.PI) * 18
            : 20 + Math.sin(t * Math.PI) * 12;
        const ph = isBackRow ? baseH * 0.88 : baseH;
        const pw = cfg.backFeature === 'kite_plates' ? 14 : 9;
        ctx.beginPath();
        ctx.moveTo(px - pw * 0.5, py + 4);
        ctx.lineTo(px - pw, py - ph * 0.55);
        ctx.lineTo(px, py - ph);
        ctx.lineTo(px + pw, py - ph * 0.48);
        ctx.lineTo(px + pw * 0.5, py + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (!silhouetteOnly && !isBackRow) {
          ctx.strokeStyle = lightenHex(cfg.accentColor, 0.35);
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py - 2);
          ctx.lineTo(px, py - ph * 0.72);
          ctx.stroke();
        }
      }
    }
  };
  drawPlateRow(true);
  drawPlateRow(false);

  // Kentrosaurus / Gigantspinosaurus shoulder spike
  if (cfg.backFeature === 'plates_to_spikes' || cfg.backFeature === 'giant_shoulder_spikes') {
    const isGiant = cfg.backFeature === 'giant_shoulder_spikes';
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 2, shoulderY - 4);
    ctx.quadraticCurveTo(
      shoulderX - (isGiant ? 28 : 14),
      shoulderY - (isGiant ? 34 : 16),
      shoulderX - (isGiant ? 48 : 24),
      shoulderY - (isGiant ? 44 : 26)
    );
    ctx.lineTo(shoulderX + 6, shoulderY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Arched Torso + Neck
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX - 24, hipY + 8);
  ctx.bezierCurveTo(hipX - 18, hipY - 46, shoulderX - 4, shoulderY - 48, shoulderX + 18, shoulderY - 12);
  ctx.quadraticCurveTo((shoulderX + neckEndX) * 0.5, (shoulderY + neckEndY) * 0.5 - 10, neckEndX, neckEndY - 6);
  ctx.lineTo(neckEndX + 2, neckEndY + 9);
  ctx.quadraticCurveTo((shoulderX + neckEndX) * 0.5 + 4, (shoulderY + neckEndY) * 0.5 + 10, shoulderX + 16, shoulderY + 18);
  ctx.quadraticCurveTo((hipX + shoulderX) * 0.5, hipY + 26, hipX - 16, hipY + 16);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    paintSkinPattern(ctx, cfg, hipX - 30, shoulderX + 25, hipY - 45, hipY + 25);
    ctx.restore();
  }
  ctx.restore();

  // Small head
  ctx.save();
  ctx.translate(neckEndX + 8, neckEndY);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(18, -3);
  ctx.lineTo(20, 6);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    drawEye(ctx, 2, -1, 2.8, cfg.accentColor, pose.blink);
  }
  ctx.restore();

  // Near legs
  drawQuadrupedLeg(ctx, hipX - 4, hipY + 10, GROUND_Y, 22, cfg.primaryColor);
  drawQuadrupedLeg(ctx, shoulderX - 2, shoulderY + 8, GROUND_Y, 18, cfg.primaryColor);
}

// ============================================================================
// 5. ANKYLOSAUR TEMPLATE (Ankylosaurus, Edmontonia)
// ============================================================================

function drawAnkylosaur(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const hasClub = cfg.tailStyle === 'club';
  const hipX = -38;
  const hipY = 58;
  const shoulderX = 36;
  const shoulderY = 60;

  // Far legs
  drawQuadrupedLeg(ctx, hipX + 12, hipY + 8, GROUND_Y, 18, darkenHex(cfg.primaryColor, 0.35));
  drawQuadrupedLeg(ctx, shoulderX + 10, shoulderY + 8, GROUND_Y, 18, darkenHex(cfg.primaryColor, 0.35));

  // Tail
  const tailTipX = hipX - 126;
  const tailTipY = hipY + 12 + pose.tailSway * 5;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 4, hipY - 12);
  ctx.quadraticCurveTo(hipX - 60, hipY - 2, tailTipX, tailTipY);
  ctx.quadraticCurveTo(hipX - 58, hipY + 14, hipX + 6, hipY + 14);
  ctx.closePath();
  ctx.fill();

  if (hasClub) {
    // Heavy bony tail club
    ctx.fillStyle = darkenHex(cfg.accentColor, 0.15);
    ctx.strokeStyle = darkenHex(cfg.primaryColor, 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(tailTipX - 6, tailTipY, 22, 14, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Wide low armored carapace
  const cx = (hipX + shoulderX) * 0.5;
  const cy = 54 + pose.breath;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 62, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dorsal armor spikes
  ctx.fillStyle = cfg.accentColor;
  ctx.strokeStyle = darkenHex(cfg.primaryColor, 0.45);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const sx = cx - 42 + i * 17;
    const sy = cy - 23 + Math.abs(i - 2.5) * 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy + 4);
    ctx.lineTo(sx, sy - 11);
    ctx.lineTo(sx + 6, sy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Edmontonia / Sauropelta / Polacanthus shoulder & hip spikes
  if (
    cfg.backFeature === 'shoulder_spikes' ||
    cfg.backFeature === 'giant_shoulder_spikes'
  ) {
    const reach = cfg.backFeature === 'giant_shoulder_spikes' ? 58 : 42;
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 8, cy - 6);
    ctx.lineTo(shoulderX + reach, cy - 26);
    ctx.lineTo(shoulderX + 18, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(shoulderX + 2, cy + 4);
    ctx.lineTo(shoulderX + reach - 8, cy - 6);
    ctx.lineTo(shoulderX + 12, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cfg.backFeature === 'hip_shield_spikes') {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    for (let s = 0; s < 4; s++) {
      const sx = hipX - 18 + s * 16;
      const sy = cy - 18;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy);
      ctx.lineTo(sx - 8, sy - 20);
      ctx.lineTo(sx + 5, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  if (!silhouetteOnly) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 26, 0, 0, Math.PI * 2);
    ctx.clip();
    paintSkinPattern(ctx, cfg, cx - 58, cx + 58, cy - 22, cy + 20);
    ctx.restore();
  }
  ctx.restore();

  // Armored Wedge Head
  ctx.save();
  ctx.translate(shoulderX + 44, 56 + pose.headBob * 0.7);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-14, -12);
  ctx.lineTo(24, -6);
  ctx.quadraticCurveTo(32, 4, 24, 14);
  ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.fill();

  // Cheek/rear skull horns
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-8, -10);
  ctx.lineTo(-18, -19);
  ctx.lineTo(-2, -10);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    drawEye(ctx, 8, -2, 3.2, cfg.accentColor, pose.blink);
  }
  ctx.restore();

  // Near legs
  drawQuadrupedLeg(ctx, hipX - 4, hipY + 8, GROUND_Y, 19, cfg.primaryColor);
  drawQuadrupedLeg(ctx, shoulderX - 4, shoulderY + 8, GROUND_Y, 19, cfg.primaryColor);
}

// ============================================================================
// 6. PACHYCEPHALOSAUR TEMPLATE
// ============================================================================

function drawPachycephalosaur(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const hipX = -12;
  const hipY = 24 + pose.breath;
  const shoulderX = 36;
  const shoulderY = 14 + pose.breath;

  drawBipedalLeg(ctx, hipX + 10, hipY + 8, GROUND_Y, darkenHex(cfg.primaryColor, 0.34), 22, 'normal');
  drawTheropodArm(ctx, shoulderX + 4, shoulderY + 12, cfg, darkenHex(cfg.primaryColor, 0.34));

  // Stiff horizontal tail (+ optional bristles on Psittacosaurus/Pegomastax)
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 8, hipY - 14);
  ctx.lineTo(hipX - 145, hipY - 10 + pose.tailSway * 3);
  ctx.lineTo(hipX + 8, hipY + 14);
  ctx.closePath();
  ctx.fill();

  if (cfg.tailStyle === 'bristle_tail') {
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 2;
    for (let b = 0; b < 8; b++) {
      const bx = hipX - 40 - b * 12;
      const by = hipY - 11 + pose.tailSway * 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - 8, by - 22);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Pegomastax porcupine quills along back
  if (cfg.backFeature === 'porcupine_quills') {
    ctx.save();
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 2.2;
    for (let q = 0; q < 9; q++) {
      const qx = hipX - 4 + q * 6;
      const qy = hipY - 14 - Math.sin((q / 8) * Math.PI) * 8;
      ctx.beginPath();
      ctx.moveTo(qx, qy);
      ctx.lineTo(qx - 10, qy - 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Torso & Neck
  const headX = 76;
  const headY = -20 + pose.headBob;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX - 10, hipY - 16);
  ctx.quadraticCurveTo(14, 0, shoulderX + 6, shoulderY - 14);
  ctx.quadraticCurveTo(54, -4, headX - 6, headY - 6);
  ctx.lineTo(headX + 2, headY + 12);
  ctx.quadraticCurveTo(56, 12, shoulderX + 12, shoulderY + 18);
  ctx.quadraticCurveTo(14, 34, hipX - 8, hipY + 16);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    paintSkinPattern(ctx, cfg, hipX - 12, shoulderX + 15, shoulderY - 16, hipY + 18);
    ctx.restore();
  }
  ctx.restore();

  // Dome Head + Knobs or Stygimoloch Spikes
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(pose.headTilt);

  // Stygimoloch crown or Dracorex flat dragon spikes
  if (cfg.headFeature === 'stygi_crown_spikes' || cfg.headFeature === 'dragon_flat_spikes') {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    const crown = [-2.6, -2.3, -2.0, -1.7];
    for (const a of crown) {
      const bx = Math.cos(a) * 14;
      const by = -4 + Math.sin(a) * 14;
      const tx = Math.cos(a) * 40;
      const ty = -6 + Math.sin(a) * 40;
      ctx.beginPath();
      ctx.moveTo(bx - 3, by + 3);
      ctx.lineTo(tx, ty);
      ctx.lineTo(bx + 4, by - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Face
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.lineTo(28, -2);
  ctx.quadraticCurveTo(34, 6, 26, 12);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fill();

  // Solid bone dome (omit dome for flat-skulled Dracorex / Homalocephale)
  if (cfg.headFeature !== 'dragon_flat_spikes' && cfg.headStyle === 'dome_head') {
    ctx.fillStyle = lightenHex(cfg.accentColor, 0.15);
    ctx.strokeStyle = darkenHex(cfg.primaryColor, 0.4);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(2, -11, 18, 15, 0.12, Math.PI * 0.95, Math.PI * 2.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Pachycephalosaurus ring of bony knobs
  if (cfg.headFeature === 'pachy_knobs') {
    ctx.fillStyle = '#fef3c7';
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(-13 + k * 5.5, -5 - Math.sin((k / 4) * Math.PI) * 3, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (!silhouetteOnly) {
    drawEye(ctx, 8, 1, 3.6, cfg.accentColor, pose.blink);
  }
  ctx.restore();

  drawBipedalLeg(ctx, hipX - 4, hipY + 12, GROUND_Y, cfg.primaryColor, 24, 'normal');
  drawTheropodArm(ctx, shoulderX - 2, shoulderY + 14, cfg, cfg.primaryColor);
}

// ============================================================================
// 7. HADROSAUR TEMPLATE
// ============================================================================

function drawHadrosaur(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const hipX = -32;
  const hipY = 26 + pose.breath;
  const shoulderX = 36;
  const shoulderY = 34 + pose.breath;

  // Far legs
  drawQuadrupedLeg(ctx, hipX + 10, hipY + 10, GROUND_Y, 24, darkenHex(cfg.primaryColor, 0.34));
  drawQuadrupedLeg(ctx, shoulderX + 12, shoulderY + 10, GROUND_Y, 14, darkenHex(cfg.primaryColor, 0.34));

  // Heavy deep swimming/balancing tail
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 10, hipY - 22);
  ctx.quadraticCurveTo(hipX - 65, hipY - 18 + pose.tailSway * 4, hipX - 154, hipY + 2 + pose.tailSway * 7);
  ctx.quadraticCurveTo(hipX - 60, hipY + 18 + pose.tailSway * 4, hipX + 10, hipY + 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Ouranosaurus rectangular sail or Hypacrosaurus high spine ridge
  if (cfg.backFeature === 'rectangular_sail') {
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.strokeStyle = darkenHex(cfg.accentColor, 0.35);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hipX - 28, hipY - 20);
    ctx.lineTo(hipX - 20, -48);
    ctx.quadraticCurveTo((hipX + shoulderX) * 0.5, -54, shoulderX + 14, -36);
    ctx.lineTo(shoulderX + 16, shoulderY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (cfg.backFeature === 'high_spine_ridge') {
    ctx.save();
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(hipX - 30, hipY - 18);
    ctx.quadraticCurveTo((hipX + shoulderX) * 0.5, -36, shoulderX + 14, shoulderY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Torso + S-curve neck
  const headX = 88;
  const headY = -12 + pose.headBob;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX - 12, hipY - 24);
  ctx.quadraticCurveTo(4, -4, shoulderX + 12, shoulderY - 22);
  ctx.quadraticCurveTo(64, 0, headX - 8, headY - 8);
  ctx.lineTo(headX + 2, headY + 10);
  ctx.quadraticCurveTo(68, 26, shoulderX + 14, shoulderY + 18);
  ctx.quadraticCurveTo(4, 52, hipX - 10, hipY + 20);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = cfg.bellyColor;
    ctx.beginPath();
    ctx.ellipse(2, 46, 46, 20, 0.08, 0, Math.PI * 2);
    ctx.fill();
    paintSkinPattern(ctx, cfg, hipX - 18, shoulderX + 20, hipY - 24, shoulderY + 22);
    ctx.restore();
  }
  ctx.restore();

  // Head + Duck Bill + Crest
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(pose.headTilt);

  // Crests
  if (cfg.headFeature === 'para_trombone') {
    // Long sweeping trombone tube crest!
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.quadraticCurveTo(-24, -42, -56, -42);
    ctx.quadraticCurveTo(-58, -32, -46, -28);
    ctx.quadraticCurveTo(-22, -26, -4, -4);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'corytho_helmet') {
    // Tall rounded half-moon Corinthian helmet crest
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.bezierCurveTo(-18, -46, 28, -48, 26, -6);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'lambeo_hatchet') {
    // Hatchet-shaped crest + backward spike
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.lineTo(14, -40);
    ctx.lineTo(32, -32);
    ctx.lineTo(22, -6);
    ctx.closePath();
    ctx.fill();
    // Backward spike
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.lineTo(-26, -26);
    ctx.lineTo(-6, -3);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'unicorn_crest') {
    // Tsintaosaurus tall forward-leaning unicorn spike crest
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(14, -46);
    ctx.lineTo(22, -42);
    ctx.lineTo(12, -8);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'straight_spike_crest') {
    // Saurolophus straight backward-pointing spike crest
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(-34, -30);
    ctx.lineTo(-30, -22);
    ctx.lineTo(8, -4);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.headFeature === 'roman_nose_arch') {
    // Gryposaurus / Kritosaurus / Muttaburrasaurus prominent Roman-nose arch
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.quadraticCurveTo(24, -22, 38, -2);
    ctx.lineTo(14, -2);
    ctx.closePath();
    ctx.fill();
  }

  // Duck-billed skull
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.quadraticCurveTo(10, -14, 24, -4);
  ctx.quadraticCurveTo(42, -3, 45, 5);
  ctx.quadraticCurveTo(42, 12, 20, 11);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    drawEye(ctx, 4, -3, 3.6, cfg.accentColor, pose.blink);
  }
  ctx.restore();

  // Near legs
  drawQuadrupedLeg(ctx, hipX - 4, hipY + 10, GROUND_Y, 24, cfg.primaryColor);

  if (cfg.armStyle === 'thumb_spike') {
    // Iguanodon raised arm with prominent conical thumb spike!
    ctx.save();
    ctx.fillStyle = cfg.primaryColor;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 6, shoulderY + 6);
    ctx.lineTo(shoulderX + 16, shoulderY + 26);
    ctx.lineTo(shoulderX + 26, shoulderY + 20);
    ctx.lineTo(shoulderX + 18, shoulderY + 34);
    ctx.lineTo(shoulderX + 2, shoulderY + 26);
    ctx.closePath();
    ctx.fill();
    // Conical thumb spike
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 16, shoulderY + 22);
    ctx.lineTo(shoulderX + 25, shoulderY + 4);
    ctx.lineTo(shoulderX + 24, shoulderY + 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    drawQuadrupedLeg(ctx, shoulderX - 2, shoulderY + 10, GROUND_Y, 15, cfg.primaryColor);
  }
}

// ============================================================================
// 8. POTBELLY TEMPLATE (Therizinosaurus, Deinocheirus)
// ============================================================================

function drawPotbelly(
  ctx: CanvasRenderingContext2D,
  cfg: VisualConfig,
  pose: PoseState,
  silhouetteOnly: boolean
): void {
  const isTherizino = cfg.armStyle === 'long_scythe';
  const hipX = -20;
  const hipY = 24 + pose.breath;
  const shoulderX = 30;
  const shoulderY = -18 + pose.breath;

  // Far leg
  drawBipedalLeg(ctx, hipX + 12, hipY + 10, GROUND_Y, darkenHex(cfg.primaryColor, 0.34), 26, 'normal');

  // Tail
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX + 4, hipY - 12);
  ctx.quadraticCurveTo(hipX - 56, hipY + 2, hipX - 112, hipY + 18 + pose.tailSway * 5);
  ctx.quadraticCurveTo(hipX - 50, hipY + 20, hipX + 8, hipY + 18);
  ctx.closePath();
  ctx.fill();

  if (cfg.tailStyle === 'feathered_fan') {
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.ellipse(hipX - 108, hipY + 18 + pose.tailSway * 5, 22, 12, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Deinocheirus tall rounded back hump
  if (cfg.backFeature === 'tall_back_hump') {
    ctx.save();
    ctx.fillStyle = cfg.primaryColor;
    ctx.beginPath();
    ctx.moveTo(hipX - 12, hipY - 16);
    ctx.bezierCurveTo(hipX - 10, -72, shoulderX + 4, -70, shoulderX + 14, shoulderY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Upright Potbelly Torso + Long Neck
  const headX = isTherizino ? 76 : 82;
  const headY = (isTherizino ? -102 : -72) + pose.headBob;
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(hipX - 14, hipY - 14);
  ctx.quadraticCurveTo(-4, -26, shoulderX, shoulderY - 12);
  ctx.quadraticCurveTo(46, -54, headX - 8, headY - 6);
  ctx.lineTo(headX, headY + 10);
  ctx.quadraticCurveTo(58, -32, shoulderX + 26, shoulderY + 14);
  ctx.quadraticCurveTo(36, 48, hipX - 6, hipY + 26);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = cfg.bellyColor;
    ctx.beginPath();
    ctx.ellipse(16, 16, 26, 30, 0.3, 0, Math.PI * 2);
    ctx.fill();
    paintSkinPattern(ctx, cfg, hipX - 16, shoulderX + 32, shoulderY - 22, hipY + 26);
    ctx.restore();
  }
  ctx.restore();

  // Head
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.lineTo(isTherizino ? 26 : 38, -2);
  ctx.quadraticCurveTo(isTherizino ? 30 : 44, 5, isTherizino ? 24 : 36, 10);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    drawEye(ctx, 2, -1, 3.2, cfg.accentColor, pose.blink);
  }
  ctx.restore();

  // Near leg
  drawBipedalLeg(ctx, hipX - 4, hipY + 12, GROUND_Y, cfg.primaryColor, 28, 'normal');

  // Massive Scythe Arms / Long Clawed Arms
  ctx.save();
  ctx.fillStyle = cfg.primaryColor;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 2, shoulderY + 4);
  ctx.lineTo(shoulderX + 34, shoulderY + 24);
  ctx.lineTo(shoulderX + 64, shoulderY + 18);
  ctx.lineTo(shoulderX + 62, shoulderY + 28);
  ctx.lineTo(shoulderX + 30, shoulderY + 35);
  ctx.lineTo(shoulderX - 8, shoulderY + 14);
  ctx.closePath();
  ctx.fill();

  // Iconic giant claws!
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  const clawLen = isTherizino ? 56 : 30;
  for (let c = 0; c < 3; c++) {
    const cy0 = shoulderY + 19 + c * 4;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 62, cy0);
    ctx.quadraticCurveTo(
      shoulderX + 62 + clawLen * 0.65,
      cy0 - 6 + c * 6,
      shoulderX + 62 + clawLen,
      cy0 + 18 + c * 8
    );
    ctx.quadraticCurveTo(
      shoulderX + 62 + clawLen * 0.5,
      cy0 + 2 + c * 5,
      shoulderX + 60,
      cy0 + 5
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
