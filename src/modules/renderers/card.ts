import { Layer, CardShape, CardItem, CardImageMask, CardAnimType } from '@/types/motion';
import { drawRoundedRect } from './shapes';
import { getInterpolatedValue } from '../keyframes/evaluator';
import { resolveColorOrGradient, isGradient } from './gradients';
import { getSceneLayer, drawNestedLayer, getRegisteredDimensions, getSceneDuration } from './registry';

const imageCache = new Map<string, HTMLImageElement>();

function getImage(src?: string | null, onImageLoad?: () => void): HTMLImageElement | null {
  if (!src || typeof src !== 'string' || !src.trim()) return null;
  let img = imageCache.get(src);
  if (!img) {
    try {
      img = new Image();
      img.onload = () => onImageLoad?.();
      img.onerror = () => {
        imageCache.delete(src);
      };
      img.src = src;
      imageCache.set(src, img);
    } catch {
      return null;
    }
  }
  return img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null;
}

/**
 * Draws a continuous-curvature smoothed rectangle (Squircle) using cubic bezier curves.
 */
export function drawSquircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const hw = w / 2;
  const hh = h / 2;
  const cx = x + hw;
  const cy = y + hh;
  // Corner offset scaled with radius
  const corner = Math.min(hw * 0.9, hh * 0.9, Math.max(4, r * 1.15));
  const k = 0.55228475; // Bezier control handle fraction

  ctx.beginPath();
  ctx.moveTo(cx - hw + corner, cy - hh);
  ctx.lineTo(cx + hw - corner, cy - hh);
  ctx.bezierCurveTo(
    cx + hw - corner * (1 - k),
    cy - hh,
    cx + hw,
    cy - hh + corner * (1 - k),
    cx + hw,
    cy - hh + corner
  );
  ctx.lineTo(cx + hw, cy + hh - corner);
  ctx.bezierCurveTo(
    cx + hw,
    cy + hh - corner * (1 - k),
    cx + hw - corner * (1 - k),
    cy + hh,
    cx + hw - corner,
    cy + hh
  );
  ctx.lineTo(cx - hw + corner, cy + hh);
  ctx.bezierCurveTo(
    cx - hw + corner * (1 - k),
    cy + hh,
    cx - hw,
    cy + hh - corner * (1 - k),
    cx - hw,
    cy + hh - corner
  );
  ctx.lineTo(cx - hw, cy - hh + corner);
  ctx.bezierCurveTo(
    cx - hw,
    cy - hh + corner * (1 - k),
    cx - hw + corner * (1 - k),
    cy - hh,
    cx - hw + corner,
    cy - hh
  );
  ctx.closePath();
}

export function drawChamferRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: number
) {
  const chamfer = Math.max(2, Math.min(w * 0.4, h * 0.4, c));
  ctx.beginPath();
  ctx.moveTo(x + chamfer, y);
  ctx.lineTo(x + w - chamfer, y);
  ctx.lineTo(x + w, y + chamfer);
  ctx.lineTo(x + w, y + h - chamfer);
  ctx.lineTo(x + w - chamfer, y + h);
  ctx.lineTo(x + chamfer, y + h);
  ctx.lineTo(x, y + h - chamfer);
  ctx.lineTo(x, y + chamfer);
  ctx.closePath();
}

export function drawTriangle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number = 5,
  outerRadius: number = 40,
  innerRadius: number = 20
) {
  let rot = (Math.PI / 2) * 3;
  let x = cx;
  let y = cy;
  const step = Math.PI / spikes;

  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    x = cx + Math.cos(rot) * outerRadius;
    y = cy + Math.sin(rot) * outerRadius;
    ctx.lineTo(x, y);
    rot += step;

    x = cx + Math.cos(rot) * innerRadius;
    y = cy + Math.sin(rot) * innerRadius;
    ctx.lineTo(x, y);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerRadius);
  ctx.closePath();
}

export function drawHexagon(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 6;
    const px = cx + rx * Math.cos(angle);
    const py = cy + ry * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Draws the outline path for a card based on its shape type.
 */
export function drawCardPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  shape: CardShape,
  radius: number
) {
  if (shape === 'squircle') {
    drawSquircle(ctx, x, y, w, h, radius || 22);
  } else if (shape === 'chamfer') {
    drawChamferRect(ctx, x, y, w, h, radius || 14);
  } else if (shape === 'rect') {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.closePath();
  } else if (shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
  } else if (shape === 'pill') {
    drawRoundedRect(ctx, x, y, w, h, Math.min(w, h) / 2);
  } else if (shape === 'triangle') {
    drawTriangle(ctx, x, y, w, h);
  } else if (shape === 'star') {
    const minDim = Math.min(w, h);
    drawStar(ctx, x + w / 2, y + h / 2, 5, minDim / 2, minDim / 4);
  } else if (shape === 'hexagon') {
    drawHexagon(ctx, x, y, w, h);
  } else {
    // 'rounded' or 'glass'
    drawRoundedRect(ctx, x, y, w, h, radius || 18);
  }
}

/**
 * Draws image inside a masked geometry within the card.
 */
function drawMaskedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  mask: CardImageMask,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  cardShape: CardShape,
  cardRadius: number,
  opacity: number = 1
) {
  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
  if (cardW <= 0 || cardH <= 0) return;

  try {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));

    if (mask === 'circle') {
      const size = Math.min(cardW, cardH) * 0.72;
      if (size > 0) {
        const cx = cardX + cardW / 2;
        const cy = cardY + cardH / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
        ctx.restore();

        // Circle border accent
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.restore();
      }
      return;
    }

    if (mask === 'triangle') {
      const sizeW = cardW * 0.75;
      const sizeH = cardH * 0.75;
      if (sizeW > 0 && sizeH > 0) {
        const mx = cardX + (cardW - sizeW) / 2;
        const my = cardY + (cardH - sizeH) / 2;
        ctx.beginPath();
        drawTriangle(ctx, mx, my, sizeW, sizeH);
        ctx.clip();
        ctx.drawImage(img, mx, my, sizeW, sizeH);
      }
      ctx.restore();
      return;
    }

    if (mask === 'star') {
      const minDim = Math.min(cardW, cardH) * 0.75;
      if (minDim > 0) {
        const cx = cardX + cardW / 2;
        const cy = cardY + cardH / 2;
        drawStar(ctx, cx, cy, 5, minDim / 2, minDim / 4);
        ctx.clip();
        ctx.drawImage(img, cx - minDim / 2, cy - minDim / 2, minDim, minDim);
      }
      ctx.restore();
      return;
    }

    if (mask === 'hexagon') {
      const sizeW = cardW * 0.75;
      const sizeH = cardH * 0.75;
      if (sizeW > 0 && sizeH > 0) {
        const mx = cardX + (cardW - sizeW) / 2;
        const my = cardY + (cardH - sizeH) / 2;
        drawHexagon(ctx, mx, my, sizeW, sizeH);
        ctx.clip();
        ctx.drawImage(img, mx, my, sizeW, sizeH);
      }
      ctx.restore();
      return;
    }

    if (mask === 'squircle') {
      const sizeW = cardW * 0.82;
      const sizeH = cardH * 0.82;
      if (sizeW > 0 && sizeH > 0) {
        const mx = cardX + (cardW - sizeW) / 2;
        const my = cardY + (cardH - sizeH) / 2;
        drawSquircle(ctx, mx, my, sizeW, sizeH, cardRadius * 0.8);
        ctx.clip();
        ctx.drawImage(img, mx, my, sizeW, sizeH);
      }
      ctx.restore();
      return;
    }

    if (mask === 'rect') {
      const sizeW = cardW * 0.82;
      const sizeH = cardH * 0.82;
      if (sizeW > 0 && sizeH > 0) {
        const mx = cardX + (cardW - sizeW) / 2;
        const my = cardY + (cardH - sizeH) / 2;
        ctx.beginPath();
        ctx.rect(mx, my, sizeW, sizeH);
        ctx.clip();
        ctx.drawImage(img, mx, my, sizeW, sizeH);
      }
      ctx.restore();
      return;
    }

    // Default: Full bleed mask honoring the outer card shape
    drawCardPath(ctx, cardX, cardY, cardW, cardH, cardShape, cardRadius);
    ctx.clip();
    ctx.drawImage(img, cardX, cardY, cardW, cardH);
    ctx.restore();
  } catch (err) {
    ctx.restore();
    console.warn('drawMaskedImage error caught:', err);
  }
}

/* ==========================================================================
   Card motion system
   Every preset returns one pose per card; cards are depth-sorted and drawn.
   ========================================================================== */

export interface CardPose {
  i: number;
  x: number;
  y: number;
  rot: number; // radians
  scale: number;
  sx: number; // extra horizontal squash (flip / perspective), negative = back face
  skewY: number; // fake perspective shear
  alpha: number;
  blur: number; // px
  z: number; // higher draws on top
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const backOut = (t: number) => {
  const x = clamp01(t);
  const c1 = 1.4;
  return 1 + (c1 + 1) * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const bounceOut = (t: number) => {
  let x = clamp01(t);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};
/** Per-card local progress for staggered presets: each card animates within its own window. */
const stagger = (p: number, k: number, n: number, windowFrac = 0.45) => {
  const start = n <= 1 ? 0 : (k / (n - 1)) * (1 - windowFrac);
  return clamp01((p - start) / windowFrac);
};
/** Converts linear 0..n progress into "move, then hold" steps (cards rest between moves). */
const steppedProgress = (s: number, hold = 0.35) => {
  const base = Math.floor(s);
  const f = s - base;
  return base + easeInOut(clamp01((f - hold) / (1 - hold)));
};
const deg = (d: number) => (d * Math.PI) / 180;

function pose(i: number, partial: Partial<CardPose>): CardPose {
  return { i, x: 0, y: 0, rot: 0, scale: 1, sx: 1, skewY: 0, alpha: 1, blur: 0, z: 0, ...partial };
}

/** 1-based focused card for the scroll presets (fractional values sit between cards). */
export function getCardFocus(layer: Layer, time: number, count: number, progress: number): number {
  const hasKf = (layer.keyframes?.cardFocus?.length ?? 0) > 0;
  if (hasKf) return getInterpolatedValue(layer, 'cardFocus', time);
  if (layer.cardAutoScroll) {
    const steps = layer.cardWrap ? count : count - 1;
    return 1 + steppedProgress(progress * steps * 0.9999);
  }
  return layer.cardFocus ?? 1;
}

export function computeCardPoses(
  layer: Layer,
  time: number,
  count: number,
  cardW: number,
  cardH: number,
  progress: number
): CardPose[] {
  const type: CardAnimType = layer.cardAnimType || 'stackSpread';
  const spread = layer.cardSpread ?? 32;
  const n = count;
  const poses: CardPose[] = [];
  const centred = (i: number) => i - (n - 1) / 2;
  const e = easeInOut(progress);

  // ---- Focus-driven scroll presets
  if (type === 'scrollHorizontal' || type === 'scrollVertical' || type === 'coverflow') {
    const focus = getCardFocus(layer, time, n, progress);
    const gap = layer.cardScrollGap ?? 24;
    const sideOpacity = clamp01(layer.cardSideOpacity ?? (type === 'coverflow' ? 0.7 : 0.45));
    const sideScale = Math.max(0.3, Math.min(1, layer.cardSideScale ?? (type === 'coverflow' ? 0.9 : 0.86)));
    const sideBlur = Math.max(0, layer.cardSideBlur ?? 0);
    const tilt = deg(Math.max(0, Math.min(70, layer.cardSideTilt ?? 35)));
    const range = Math.max(0.5, layer.cardVisibleRange ?? 2.5);
    const wrap = Boolean(layer.cardWrap);
    const vertical = type === 'scrollVertical';

    for (let i = 0; i < n; i++) {
      let off = i + 1 - (wrap ? (((focus - 1) % n) + n) % n + 1 : Math.max(1, Math.min(n, focus)));
      if (wrap) off = ((((off + n / 2) % n) + n) % n) - n / 2;
      const d = Math.abs(off);
      const sign = Math.sign(off);
      // Opacity falls off faster than linearly: neighbours dim, cards two steps away nearly vanish
      const edge = clamp01((range + 0.5 - d) / 0.5);
      const alpha = Math.pow(sideOpacity, Math.pow(d, 1.35)) * edge;
      const scale = Math.pow(sideScale, d);
      if (type === 'coverflow') {
        const near = Math.min(1, d);
        const step = cardW * 0.42 + gap * 0.6;
        poses.push(
          pose(i, {
            x: sign * (near * (cardW * 0.62 + gap) + Math.max(0, d - 1) * step),
            scale,
            sx: Math.cos(tilt * near),
            skewY: -sign * Math.sin(tilt * near) * 0.18,
            alpha,
            blur: sideBlur * d,
            z: -d,
          })
        );
      } else {
        const step = (vertical ? cardH : cardW) * (0.5 + 0.5 * sideScale) + gap;
        poses.push(
          pose(i, {
            x: vertical ? 0 : off * step,
            y: vertical ? off * step : 0,
            scale,
            alpha,
            blur: sideBlur * d,
            z: -d,
          })
        );
      }
    }
    return poses;
  }

  for (let i = 0; i < n; i++) {
    const c = centred(i);
    switch (type) {
      case 'stack': {
        // Collapsed pile → neat depth stack (card 1 in front)
        poses.push(pose(i, { y: -i * (spread * 0.6 + 6) * e, scale: 1 - i * 0.07 * e, alpha: 1 - i * 0.12 * e, z: -i }));
        break;
      }
      case 'stackSpread': {
        // Pile → gently arched row
        poses.push(
          pose(i, {
            x: c * (cardW * 0.55 + spread) * e,
            y: c * c * spread * 0.18 * e - (1 - e) * i * 4,
            rot: deg(c * 5) * e,
            z: -Math.abs(c) - i * 0.01,
          })
        );
        break;
      }
      case 'fan': {
        // Hand of cards fanning around a pivot below the deck
        const R = cardH * 1.6;
        const a = deg(c * (9 + spread * 0.18)) * e;
        poses.push(pose(i, { x: Math.sin(a) * R, y: R - Math.cos(a) * R, rot: a, z: c }));
        break;
      }
      case 'linearArray': {
        // Row builds from the centre with a staggered slide
        const lp = easeOut(stagger(progress, Math.abs(Math.round(c * 2)) / 2, Math.ceil(n / 2) + 1, 0.5));
        poses.push(pose(i, { x: c * (cardW + spread) * lp, alpha: 0.25 + 0.75 * lp, scale: 0.9 + 0.1 * lp, z: -Math.abs(c) }));
        break;
      }
      case 'circularArray': {
        // 3D carousel ring with depth sorting
        const th = (i / n) * Math.PI * 2 + progress * Math.PI * 2;
        const depth = Math.cos(th);
        const R = cardW * 0.75 + spread * 2;
        poses.push(
          pose(i, {
            x: Math.sin(th) * R,
            y: -depth * spread * 0.35,
            scale: 0.62 + 0.38 * (depth + 1) / 2,
            sx: 0.75 + 0.25 * Math.abs(depth),
            alpha: 0.3 + 0.7 * (depth + 1) / 2,
            z: depth,
          })
        );
        break;
      }
      case 'fallingStack': {
        // Back cards land first, each with a bounce; the deck builds up
        const k = n - 1 - i;
        const lp = stagger(progress, k, n, 0.42);
        poses.push(
          pose(i, {
            y: -i * 5 - (1 - bounceOut(lp)) * (cardH * 2.6),
            rot: deg((1 - lp) * (i % 2 === 0 ? 9 : -9)),
            alpha: clamp01(lp * 4),
            z: -i,
          })
        );
        break;
      }
      case 'queue':
      case 'swipe':
      case 'stackShift': {
        // Continuous deck cycling: the front card leaves, the rest step forward
        const s = steppedProgress(progress * n);
        const v = ((((i - s + 1) % n) + n) % n) - 1; // [-1, n-1): <0 = leaving
        if (v < 0) {
          const f = -v; // 0 → 1 while leaving
          if (type === 'queue') {
            poses.push(pose(i, { y: f * cardH * 0.9, scale: 1 + f * 0.05, alpha: 1 - f, z: 1 }));
          } else if (type === 'swipe') {
            poses.push(pose(i, { x: f * cardW * 1.5, y: -f * 20, rot: deg(f * 22), alpha: 1 - Math.pow(f, 3), z: 1 }));
          } else {
            // stackShift: lift up and slide to the back of the deck
            const back = n - 1;
            poses.push(
              pose(i, {
                y: -Math.sin(f * Math.PI) * cardH * 0.85 - f * back * (spread * 0.6 + 6),
                x: Math.sin(f * Math.PI) * spread * 0.4,
                scale: 1 - f * back * 0.07,
                z: f < 0.5 ? 1 : -n,
              })
            );
          }
        } else {
          const fadeIn = type === 'stackShift' ? 1 : clamp01(n - 1 - v);
          poses.push(pose(i, { y: -v * (spread * 0.6 + 6), scale: 1 - v * 0.07, alpha: (1 - v * 0.12) * fadeIn, z: -v }));
        }
        break;
      }
      case 'cascade': {
        // Staircase reveal: each card steps out diagonally behind the previous one
        const lp = easeOut(stagger(progress, i, n, 0.45));
        poses.push(
          pose(i, {
            x: (i - (n - 1) / 2) * spread * 1.3 * lp,
            y: (i - (n - 1) / 2) * spread * 0.85 * lp,
            scale: 1 - i * 0.03,
            alpha: 0.2 + 0.8 * lp,
            z: -i,
          })
        );
        break;
      }
      case 'flip': {
        // Row of cards flipping from back to front, one after another
        const lp = easeInOut(stagger(progress, i, n, 0.4));
        poses.push(pose(i, { x: c * (cardW * 0.62 + spread), sx: -Math.cos(lp * Math.PI), z: -Math.abs(c) }));
        break;
      }
      case 'dealOut': {
        // Cards dealt from a central deck into a grid, spinning as they fly
        const cols = Math.ceil(Math.sqrt(n * 1.6));
        const rows = Math.ceil(n / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const tx = (col - (cols - 1) / 2) * (cardW * 0.55 + spread);
        const ty = (row - (rows - 1) / 2) * (cardH * 0.55 + spread);
        const lp = easeOut(stagger(progress, i, n, 0.35));
        poses.push(
          pose(i, {
            x: tx * lp,
            y: ty * lp + (1 - lp) * (-i * 2),
            rot: deg((1 - lp) * (i % 2 === 0 ? 180 : -180)),
            scale: 1 - 0.45 * lp,
            z: lp > 0 && lp < 1 ? 2 : -i,
          })
        );
        break;
      }
      case 'shuffle': {
        // Split the deck left/right, then riffle back together
        const side = i % 2 === 0 ? -1 : 1;
        const split = easeInOut(clamp01(progress / 0.4));
        const merge = easeInOut(stagger(clamp01((progress - 0.45) / 0.55), i, n, 0.5));
        const out = split * (1 - merge);
        poses.push(
          pose(i, {
            x: side * (cardW * 0.58) * out,
            y: -i * 3 - Math.sin(merge * Math.PI) * 14,
            rot: deg(side * 7 * out),
            z: merge > 0 ? -i + merge * 0.5 : side > 0 ? -i : -i - 0.5,
          })
        );
        break;
      }
      case 'grid': {
        // Cards pop into a tidy grid with a springy stagger
        const cols = Math.ceil(Math.sqrt(n));
        const rows = Math.ceil(n / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const lp = stagger(progress, i, n, 0.4);
        poses.push(
          pose(i, {
            x: (col - (cols - 1) / 2) * (cardW * 0.55 + spread),
            y: (row - (rows - 1) / 2) * (cardH * 0.55 + spread),
            scale: 0.5 * backOut(lp),
            alpha: clamp01(lp * 3),
            z: -i,
          })
        );
        break;
      }
      default: {
        // 'float': soft stacked deck bobbing on independent waves (time-based, loops forever)
        const bob = Math.sin(time * 1.6 + i * 0.9);
        poses.push(
          pose(i, {
            y: -i * (spread * 0.6 + 6) + bob * 6,
            x: Math.sin(time * 1.1 + i * 1.7) * 4,
            rot: deg(Math.sin(time * 1.3 + i) * 1.8),
            scale: 1 - i * 0.05,
            alpha: 1 - i * 0.12,
            z: -i,
          })
        );
      }
    }
  }
  return poses;
}

/**
 * Renders an animated Card Stack with clean smoothed-out rectangle / squircle geometry,
 * custom card shapes, image masking (circle, rect, triangle, star, hexagon),
 * full keyframe-able 0-100% animation slider (`cardProgress`), and animation presets:
 * - circularArray: Cards distributed in a rotating circular ring
 * - linearArray: Cards aligned in a clean horizontal/vertical row
 * - fallingStack: Cards cascading/dropping into a stack from above
 * - stackSpread: Cards spreading out dynamically from center
 * - queue: Perspective queue sliding forward
 * - stack: Classic layered 3D depth stack
 */
export function renderCardShape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  onImageLoad?: () => void,
  tr?: { scaleX?: number; scaleY?: number; opacity?: number }
) {
  const cardW = Math.max(40, layer.width || 240);
  const cardH = Math.max(30, layer.height || 150);
  const duration = Math.max(0.5, layer.cardAnimDuration ?? 3.0);
  const loopMode = layer.cardAnimLoop || 'loop';
  const globalRadius = Math.max(2, layer.cardBorderRadius ?? 22);
  const globalColor = layer.cardColor || '#6366f1';
  const globalShape: CardShape = layer.cardShape || 'squircle';
  const showContent = layer.cardShowContent ?? false;
  const globalImageMask: CardImageMask = layer.cardImageMask || 'none';

  // Use card items if defined in layer system; otherwise generate virtual cards
  const hasItems = Array.isArray(layer.cardItems) && layer.cardItems.length > 0;
  const count = hasItems
    ? layer.cardItems!.length
    : Math.max(2, Math.min(12, layer.cardCount ?? 3));

  // Compute normalized animation progress 0 -> 1 (driven by keyframes if set, otherwise time cycle)
  const hasKf = (layer.keyframes?.cardProgress?.length ?? 0) > 0;
  let progress = 0;
  if (hasKf) {
    progress = Math.max(0, Math.min(100, getInterpolatedValue(layer, 'cardProgress', time))) / 100;
  } else if (typeof layer.cardProgress === 'number') {
    progress = Math.max(0, Math.min(100, layer.cardProgress)) / 100;
  } else if (loopMode === 'loop') {
    progress = (time % duration) / duration;
  } else if (loopMode === 'pingpong') {
    const p2 = (time % (duration * 2)) / duration;
    progress = p2 > 1 ? 2 - p2 : p2;
  } else {
    progress = Math.min(1, time / duration);
  }

  // Respect layer transform opacity so keyframing opacity works properly
  const layerOpacity = tr?.opacity !== undefined ? tr.opacity : 1;

  // Poses for every card, drawn back → front by depth
  const poses = computeCardPoses(layer, time, count, cardW, cardH, progress).sort((a, b) => a.z - b.z);
  const frontIdx = poses.length > 0 ? poses[poses.length - 1].i : 0;

  ctx.save();

  for (const P of poses) {
    if (P.alpha <= 0.005 || P.scale <= 0.005 || Math.abs(P.sx) <= 0.005) continue;
    const i = P.i;
    const isFront = i === frontIdx;
    const backFace = P.sx < 0;
    const alpha = P.alpha;
    ctx.save();

    ctx.translate(P.x, P.y);
    ctx.rotate(P.rot);
    if (P.skewY) ctx.transform(1, P.skewY, 0, 1, 0, 0);
    ctx.scale(P.scale * P.sx, P.scale);
    if (P.blur > 0.2) {
      const existing = ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : '';
      ctx.filter = `${existing}blur(${P.blur.toFixed(1)}px)`;
    }

    // Multiply card alpha by layer opacity to honor keyframed opacity
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha * layerOpacity));

    // Resolve per-card properties from CardItem (layer system) or layer defaults
    const item: Partial<CardItem> = hasItems && layer.cardItems![i] ? layer.cardItems![i] : {};
    const cardShape = item.shape || globalShape;
    const cardRadius = item.borderRadius ?? globalRadius;
    const itemColor = item.color || globalColor;
    const itemGradEnd = item.gradientEnd || layer.cardGradientEnd || '#181826';
    const imageSrc = item.imageSrc || layer.cardImageSrc;
    const imageMask = item.imageMask || globalImageMask;

    const hw = cardW / 2;
    const hh = cardH / 2;

    // Card drop shadow (optional — glass styles look better without it)
    if (layer.cardShadow !== false) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
    }

    // Back face (flip preset): plain card back, no content
    if (backFace) {
      drawCardPath(ctx, -hw, -hh, cardW, cardH, cardShape, cardRadius);
      ctx.fillStyle = layer.cardGradientEnd || '#18181f';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();
      ctx.save();
      drawCardPath(ctx, -hw, -hh, cardW, cardH, cardShape, cardRadius);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let k = -cardH; k < cardW + cardH; k += 12) {
        ctx.beginPath();
        ctx.moveTo(-hw + k, -hh);
        ctx.lineTo(-hw + k - cardH, hh);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      continue;
    }

    // 1. Draw Card Shape Path
    drawCardPath(ctx, -hw, -hh, cardW, cardH, cardShape, cardRadius);

    // 2. Fill with Color / Gradient / Glass
    if (cardShape === 'glass') {
      ctx.fillStyle = isFront ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();

      // Specular glass sheen
      ctx.save();
      drawCardPath(ctx, -hw, -hh, cardW, cardH, cardShape, cardRadius);
      ctx.clip();
      const glassGrad = ctx.createLinearGradient(-hw, -hh, -hw, 0);
      glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
      glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(-hw, -hh, cardW, cardH * 0.5);
      ctx.restore();
    } else if (isGradient(itemColor)) {
      ctx.fillStyle = resolveColorOrGradient(ctx, itemColor, -hw, -hh, cardW, cardH);
      ctx.fill();
    } else {
      const cardGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      cardGrad.addColorStop(0, itemColor);
      cardGrad.addColorStop(1, itemGradEnd);
      ctx.fillStyle = cardGrad;
      ctx.fill();
    }

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // 3. Image with Masking
    if (imageSrc) {
      try {
        const imgObj = getImage(imageSrc, onImageLoad);
        if (imgObj) {
          drawMaskedImage(
            ctx,
            imgObj,
            imageMask,
            -hw,
            -hh,
            cardW,
            cardH,
            cardShape,
            cardRadius,
            isFront ? 0.95 : 0.75
          );
        }
      } catch {
        // Safe fallback
      }
    }

    // 3b. Linked scene layer rendered inside the card (live, follows the timeline)
    if (item.sourceLayerId && item.sourceLayerId !== layer.id) {
      const src = getSceneLayer(item.sourceLayerId);
      if (src) {
        ctx.save();
        drawCardPath(ctx, -hw, -hh, cardW, cardH, cardShape, cardRadius);
        ctx.clip();
        const dims = getRegisteredDimensions(ctx, src);
        const pad = 0.86;
        const fit = item.sourceFit || 'contain';
        const fx = (cardW * pad) / Math.max(1, dims.width);
        const fy = (cardH * pad) / Math.max(1, dims.height);
        const k = (fit === 'cover' ? Math.max(fx, fy) / pad : fit === 'none' ? 1 : Math.min(fx, fy)) * (item.sourceScale ?? 1);
        ctx.translate(item.sourceOffsetX ?? 0, item.sourceOffsetY ?? 0);
        ctx.scale(k, k);
        drawNestedLayer(ctx, src, time, getSceneDuration());
        ctx.restore();
      }
    }

    // 4. Card Border Stroke
    const bWidth = item.borderWidth ?? layer.cardBorderWidth ?? 2;
    const bColor =
      item.borderColor ||
      layer.cardBorderColor ||
      (isFront ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.18)');
    const bStyle = layer.cardBorderStyle || 'solid';

    if (bWidth > 0 && bStyle !== 'none') {
      ctx.save();
      drawCardPath(ctx, -hw, -hh, cardW, cardH, cardShape, cardRadius);
      if (bStyle === 'dashed') {
        ctx.setLineDash([6, 4]);
      } else if (bStyle === 'dotted') {
        ctx.setLineDash([2, 3]);
      }
      ctx.lineWidth = bWidth;
      ctx.strokeStyle = resolveColorOrGradient(ctx, bColor, -hw, -hh, cardW, cardH);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Optional Mock Text & Badges (Only when cardShowContent is explicitly true)
    if (showContent && (isFront || hasItems)) {
      const title = item.title || layer.cardTitle || '';
      const subtitle = item.subtitle || layer.cardSubtitle || '';
      const badge = item.badge || layer.cardBadge || '';
      // Content text scales with card size so it stays legible at any resolution
      const ts = Math.max(0.9, cardW / 220) * (layer.cardFontScale ?? 1);
      const bW = Math.min(110 * ts, cardW * 0.45);
      const bH = 22 * ts;

      // Badge Pill
      if (badge) {
        ctx.save();
        ctx.translate(-hw + 16 * ts, -hh + 16 * ts);
        drawRoundedRect(ctx, 0, 0, bW, bH, bH / 2);
        ctx.fillStyle = 'rgba(147, 51, 234, 0.28)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#e9d5ff';
        ctx.font = `bold ${Math.round(11 * ts)}px "Inter", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, bW / 2, bH / 2);
        ctx.restore();
      }

      // Title & Subtitle
      if (title) {
        ctx.fillStyle = item.textColor || '#ffffff';
        ctx.font = `bold ${Math.round(18 * ts)}px "Inter", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(title, -hw + 18 * ts, -hh + (badge ? 50 : 22) * ts);
      }

      if (subtitle) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.font = `${Math.round(13 * ts)}px "Inter", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(subtitle, -hw + 18 * ts, -hh + (badge ? 78 : 48) * ts);
      }

      // Accent Line
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 18, hh - 16);
      ctx.lineTo(hw - 18, hh - 16);
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}
