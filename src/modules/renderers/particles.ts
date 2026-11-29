import { Layer, ParticleShape } from '@/types/motion';

/** Deterministic hash → [0, 1). Same (i, k, seed) always gives the same number, so frames are stable. */
function rnd(i: number, k: number, seed: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453;
  return x - Math.floor(x);
}

const DEFAULT_COLORS = ['#a78bfa', '#f472b6', '#38bdf8', '#fbbf24', '#34d399'];

function drawStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHeart(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.35);
  ctx.bezierCurveTo(-r * 1.1, -r * 0.4, -r * 0.45, -r * 1.05, 0, -r * 0.45);
  ctx.bezierCurveTo(r * 0.45, -r * 1.05, r * 1.1, -r * 0.4, 0, r * 0.35);
  ctx.closePath();
  ctx.fill();
}

function drawParticle(
  ctx: CanvasRenderingContext2D,
  shape: ParticleShape,
  size: number,
  i: number,
  seed: number,
  vx = 0,
  vy = 0
) {
  let s = shape;
  if (s === 'mixed') {
    const pick = Math.floor(rnd(i, 9, seed) * 3);
    s = pick === 0 ? 'square' : pick === 1 ? 'circle' : 'star';
  }
  switch (s) {
    case 'square':
      ctx.fillRect(-size / 2, -size * 0.3, size, size * 0.6);
      break;
    case 'star':
      drawStar(ctx, size * 0.7);
      break;
    case 'heart':
      drawHeart(ctx, size * 0.75);
      break;
    case 'streak': {
      const len = Math.max(size * 2, Math.hypot(vx, vy) * 0.05);
      const ang = Math.atan2(vy, vx);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillRect(-len, -size * 0.18, len, size * 0.36);
      ctx.restore();
      break;
    }
    default:
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
  }
}

/**
 * Procedural particle system. Fully deterministic in time so it scrubs, loops and exports cleanly.
 * Emission area is the layer's width × height, centered on the layer origin.
 */
export function renderParticlesShape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  tr?: { scaleX: number; scaleY: number }
) {
  const sx = tr?.scaleX ?? 1;
  const sy = tr?.scaleY ?? 1;
  const W = Math.max(20, (layer.width || 420) * Math.abs(sx));
  const H = Math.max(20, (layer.height || 260) * Math.abs(sy));
  const k = Math.sqrt(Math.abs(sx * sy)) || 1;

  const mode = layer.particleMode || 'confetti';
  const shape: ParticleShape =
    layer.particleShape ||
    (mode === 'rain' || mode === 'starfield' ? 'streak' : mode === 'sparkle' ? 'star' : 'circle');
  const count = Math.max(1, Math.min(400, Math.round(layer.particleCount ?? 80)));
  const colors = layer.particleColors && layer.particleColors.length > 0 ? layer.particleColors : DEFAULT_COLORS;
  const baseSize = Math.max(1, (layer.particleSize ?? 8) * k);
  const sizeVar = Math.max(0, Math.min(1, layer.particleSizeVariance ?? 0.5));
  const speed = Math.max(0.05, layer.particleSpeed ?? 1);
  const gravity = layer.particleGravity ?? 1;
  const spread = Math.max(5, Math.min(360, layer.particleSpread ?? 70));
  const life = Math.max(0.2, layer.particleLifetime ?? 2.4);
  const seed = layer.particleSeed ?? 1;
  const fade = layer.particleFade !== false;
  const spin = layer.particleSpin !== false;
  const localT = Math.max(0, time - (layer.startTime ?? 0));

  if (layer.particleShowArea) {
    ctx.save();
    ctx.strokeStyle = 'rgba(167,139,250,0.35)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1;
    ctx.strokeRect(-W / 2, -H / 2, W, H);
    ctx.restore();
  }

  ctx.save();
  if (layer.particleGlow || mode === 'fireflies' || mode === 'sparkle' || mode === 'fireworks') {
    ctx.globalCompositeOperation = 'lighter';
  }
  const baseAlpha = ctx.globalAlpha;

  const sizeOf = (i: number) => baseSize * (1 - sizeVar * 0.8 + rnd(i, 1, seed) * sizeVar * 1.6);
  const colorOf = (i: number) => colors[Math.floor(rnd(i, 2, seed) * colors.length) % colors.length];

  // ---- One-shot / repeating bursts (confetti, burst, fireworks)
  if (mode === 'confetti' || mode === 'burst' || mode === 'fireworks') {
    const interval = Math.max(0.3, layer.particleInterval ?? 2.5);
    const loop = layer.particleLoop !== false;
    const cycles = loop ? [Math.floor(localT / interval), Math.floor(localT / interval) - 1] : [0];

    cycles.forEach((cyc) => {
      if (cyc < 0) return;
      const tau = localT - cyc * interval; // age of this burst
      if (tau < 0 || tau > life) return;
      // Fireworks: burst point jumps around the area each cycle
      const ox = mode === 'fireworks' ? (rnd(cyc, 20, seed) - 0.5) * W * 0.7 : 0;
      const oy = mode === 'fireworks' ? (rnd(cyc, 21, seed) - 0.5) * H * 0.5 - H * 0.1 : mode === 'confetti' ? H / 2 : 0;

      for (let i = 0; i < count; i++) {
        const id = i + cyc * 1000;
        const delay = mode === 'confetti' ? rnd(id, 3, seed) * 0.25 : 0;
        const t = tau - delay;
        if (t < 0) continue;
        const lifeI = life * (0.6 + rnd(id, 4, seed) * 0.4);
        if (t > lifeI) continue;

        // Emission direction: confetti shoots upward in a cone; bursts are radial within `spread`
        const centerAng = mode === 'confetti' ? -Math.PI / 2 : -Math.PI / 2;
        const ang = centerAng + (rnd(id, 5, seed) - 0.5) * ((spread * Math.PI) / 180);
        const v0 = (mode === 'confetti' ? H * 1.6 : Math.min(W, H) * 1.1) * speed * (0.45 + rnd(id, 6, seed) * 0.75);
        const drag = mode === 'confetti' ? 1.6 : 2.2;
        const decay = (1 - Math.exp(-drag * t)) / drag;
        const g = gravity * H * 0.9 * k;
        let px = ox + Math.cos(ang) * v0 * decay;
        let py = oy + Math.sin(ang) * v0 * decay + 0.5 * g * t * t * 0.6;
        // Confetti flutter
        if (mode === 'confetti') px += Math.sin(t * 6 + i) * 10 * k;
        const vx = Math.cos(ang) * v0 * Math.exp(-drag * t);
        const vy = Math.sin(ang) * v0 * Math.exp(-drag * t) + g * t * 0.6;
        if (mode === 'confetti') py = Math.min(py, H / 2 + 40);

        const lifeP = t / lifeI;
        const a = fade ? Math.max(0, 1 - Math.pow(lifeP, 2.2)) : 1;
        ctx.save();
        ctx.translate(px, py);
        if (spin && shape !== 'streak') {
          const rot = (rnd(id, 7, seed) - 0.5) * 12 * t;
          ctx.rotate(rot);
          if (mode === 'confetti') ctx.scale(Math.cos(t * (4 + rnd(id, 8, seed) * 6)), 1);
        }
        ctx.globalAlpha = baseAlpha * a;
        ctx.fillStyle = colorOf(id);
        drawParticle(ctx, mode === 'fireworks' && shape === 'circle' ? 'circle' : shape, sizeOf(id) * (mode === 'fireworks' ? 0.7 : 1), id, seed, vx, vy);
        ctx.restore();
      }
    });
    ctx.restore();
    return;
  }

  // ---- Continuous emitters
  for (let i = 0; i < count; i++) {
    const lifeI = life * (0.7 + rnd(i, 4, seed) * 0.6) / speed;
    const phase = rnd(i, 3, seed) * lifeI;
    const age = (localT + phase) % lifeI;
    const p = age / lifeI; // 0..1 through this particle's life
    const rx = rnd(i, 10, seed);
    const ry = rnd(i, 11, seed);
    const size = sizeOf(i);
    let px = 0;
    let py = 0;
    let a = 1;
    let vx = 0;
    let vy = 0;
    let scale = 1;

    switch (mode) {
      case 'snow':
        px = (rx - 0.5) * W + Math.sin(age * 1.4 + i) * 18 * k;
        py = -H / 2 + p * H;
        a = Math.min(1, p * 6, (1 - p) * 6);
        break;
      case 'rain':
        vx = W * 0.15;
        vy = H * 2.2;
        px = (rx - 0.5) * W + p * W * 0.08;
        py = -H / 2 + p * H;
        a = 0.8 * Math.min(1, (1 - p) * 8);
        break;
      case 'bubbles':
        px = (rx - 0.5) * W + Math.sin(age * 2.2 + i) * 14 * k;
        py = H / 2 - p * H;
        scale = 0.6 + p * 0.6;
        a = Math.min(1, p * 5) * (1 - Math.max(0, p - 0.85) / 0.15);
        break;
      case 'sparkle':
        px = (rx - 0.5) * W;
        py = (ry - 0.5) * H;
        scale = Math.sin(p * Math.PI);
        a = scale;
        break;
      case 'fireflies': {
        const wobT = localT * 0.4 * speed;
        px = (rx - 0.5) * W * 0.9 + Math.sin(wobT * (0.7 + rx) + i) * W * 0.08;
        py = (ry - 0.5) * H * 0.9 + Math.cos(wobT * (0.9 + ry) + i * 1.7) * H * 0.08;
        a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(localT * 3 * speed + i * 2.3));
        break;
      }
      case 'starfield': {
        const ang = rx * Math.PI * 2;
        const dist = Math.pow(p, 2.2) * Math.max(W, H) * 0.75;
        px = Math.cos(ang) * dist;
        py = Math.sin(ang) * dist;
        vx = Math.cos(ang) * dist * 4;
        vy = Math.sin(ang) * dist * 4;
        scale = 0.3 + p * 1.2;
        a = Math.min(1, p * 4);
        if (Math.abs(px) > W / 2 || Math.abs(py) > H / 2) a = 0;
        break;
      }
      case 'smoke':
        px = (rx - 0.5) * W * 0.25 + Math.sin(age * 1.3 + i) * 20 * k * p;
        py = H / 2 - p * H;
        scale = 1 + p * 3.5;
        a = 0.35 * Math.sin(p * Math.PI);
        break;
    }
    if (a <= 0.01) continue;

    ctx.save();
    ctx.translate(px, py);
    if (spin && shape !== 'streak' && mode !== 'smoke') ctx.rotate((rnd(i, 7, seed) - 0.5) * 4 * localT);
    ctx.globalAlpha = baseAlpha * (fade ? a : Math.min(1, a * 2));
    const col = colorOf(i);
    if (mode === 'fireflies' || (mode === 'sparkle' && layer.particleGlow !== false)) {
      ctx.shadowColor = col;
      ctx.shadowBlur = size * 2.5;
    }
    if (mode === 'smoke') {
      const r = (size * scale) / 2 + 6 * k;
      const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2);
      grd.addColorStop(0, col);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'bubbles') {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1, size * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, (size * scale) / 2 + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-size * scale * 0.15, -size * scale * 0.15, size * scale * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = col;
      drawParticle(ctx, shape, size * scale, i, seed, vx, vy);
    }
    ctx.restore();
  }
  ctx.restore();
}
