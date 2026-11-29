import { Layer } from '@/types/motion';
import { Easings } from '../easing/easings';
import { loadGoogleFont, buildCanvasFontString } from '../fonts/googleFonts';
import { getInterpolatedValue } from '../keyframes/evaluator';
import { resolveColorOrGradient } from './gradients';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*<>[]{}';

/** Splits a text layer into display lines (supports "\n" and the uppercase toggle). */
export function getTextLines(layer: Layer): string[] {
  if (layer.textEffect === 'counter') return [formatCounter(layer, 1)];
  let str = layer.text ?? 'TEXT';
  if (str.length === 0) str = ' ';
  if (layer.textUppercase) str = str.toUpperCase();
  return str.split(/\r?\n/);
}

/** Formats the animated number for the "counter" text effect at progress p (0..1). */
export function formatCounter(layer: Layer, p: number): string {
  const from = layer.counterFrom ?? 0;
  const to = layer.counterTo ?? 100;
  const dec = Math.max(0, Math.min(4, Math.round(layer.counterDecimals ?? 0)));
  const v = from + (to - from) * Easings.expoOut(Math.max(0, Math.min(1, p)));
  const num = layer.counterSeparator
    ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
    : v.toFixed(dec);
  return `${layer.counterPrefix ?? ''}${num}${layer.counterSuffix ?? ''}`;
}

function hash01(n: number): number {
  const x = Math.sin(n * 91.345 + 47.853) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Renders kinetic text layers with various motion effects, Google Fonts,
 * multi-line layout, and keyframable animation progress (0-100%) and speed.
 */
export function renderTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  totalDuration: number,
  tr?: { scaleX: number; scaleY: number }
) {
  if (layer.fontFamily) {
    loadGoogleFont(layer.fontFamily);
  }

  const fontSize = layer.fontSize || 48;
  let lines = getTextLines(layer);
  let effect = layer.textEffect || 'none';
  const speed = Math.max(0.1, Math.min(10, layer.textSpeed || 1.0));
  const spacing = layer.letterSpacing ?? 0;
  const lineH = fontSize * (layer.lineHeight ?? 1.25);
  const align = layer.textAlign || 'center';
  const stagger = Math.max(0.05, Math.min(1.5, layer.textStagger ?? 0.7));

  // Keyframable text animation progress (0 to 100%)
  const hasTextKf = Boolean(layer.keyframes?.textProgress && layer.keyframes.textProgress.length > 0);
  const rawProgress = getInterpolatedValue(layer, 'textProgress', time);
  const animProgress = Math.max(0, Math.min(1, rawProgress / 100));

  // Effective progress 'p' (0..1): keyframes > manual slider < 100 > auto-play preview for motion effects
  let p = animProgress;
  if (!hasTextKf) {
    if (layer.textProgress !== undefined && layer.textProgress < 100) {
      p = animProgress;
    } else if (effect !== 'none' && time >= 0) {
      const localT = Math.max(0, time - (layer.startTime ?? 0));
      const effectDuration = Math.min(totalDuration * 0.6, 2.0 / speed);
      p = Math.min(1, Math.max(0, (localT * speed) / (effectDuration || 2.0)));
    }
  }

  // Counter: render the interpolated number as plain, fully revealed text
  if (effect === 'counter') {
    lines = [formatCounter(layer, p)];
    effect = 'none';
    p = 1;
  }

  ctx.font = buildCanvasFontString(layer.fontFamily, fontSize, layer.fontWeight, layer.fontStyle);
  ctx.textBaseline = 'middle';

  // Per-line metrics (manual letter spacing so all effects lay out identically)
  const charWidthCache = new Map<string, number>();
  const cw = (ch: string) => {
    let w = charWidthCache.get(ch);
    if (w === undefined) {
      w = ctx.measureText(ch).width;
      charWidthCache.set(ch, w);
    }
    return w;
  };
  const lineWidth = (ln: string) => {
    let w = 0;
    for (const ch of ln) w += cw(ch);
    return w + Math.max(0, ln.length - 1) * spacing;
  };
  const widths = lines.map(lineWidth);
  const blockW = Math.max(40, ...widths);
  const blockH = lineH * lines.length;
  const lineStartX = (i: number) =>
    align === 'left' ? -blockW / 2 : align === 'right' ? blockW / 2 - widths[i] : -widths[i] / 2;
  const lineY = (i: number) => -blockH / 2 + lineH * (i + 0.5);

  const fillStyle = resolveColorOrGradient(ctx, layer.fill || '#ffffff', -blockW / 2, -blockH / 2, blockW, blockH);
  const hasStroke = layer.borderWidth > 0 && layer.borderStyle !== 'none' && Boolean(layer.stroke);
  const avgScale = (Math.abs(tr?.scaleX ?? 1) + Math.abs(tr?.scaleY ?? 1)) / 2 || 1;
  const strokeStyle = hasStroke
    ? resolveColorOrGradient(ctx, layer.stroke, -blockW / 2, -blockH / 2, blockW, blockH)
    : null;

  ctx.fillStyle = fillStyle;
  if (layer.textShadowColor && ((layer.textShadowBlur ?? 0) > 0 || layer.textShadowOffsetX || layer.textShadowOffsetY)) {
    ctx.shadowColor = layer.textShadowColor;
    ctx.shadowBlur = layer.textShadowBlur ?? 0;
    ctx.shadowOffsetX = layer.textShadowOffsetX ?? 0;
    ctx.shadowOffsetY = layer.textShadowOffsetY ?? 0;
  }

  const drawGlyph = (ch: string, x: number, y: number) => {
    ctx.fillText(ch, x, y);
    if (strokeStyle) {
      ctx.lineWidth = layer.borderWidth / avgScale;
      ctx.strokeStyle = strokeStyle;
      ctx.strokeText(ch, x, y);
    }
  };

  /** Iterates every visible character with its global index and layout position. */
  const totalChars = lines.reduce((a, l) => a + l.length, 0) || 1;
  const forEachChar = (
    cb: (ch: string, globalIdx: number, x: number, y: number, w: number, lineIdx: number) => void
  ) => {
    let g = 0;
    lines.forEach((ln, li) => {
      let x = lineStartX(li);
      const y = lineY(li);
      for (const ch of ln) {
        const w = cw(ch);
        cb(ch, g, x, y, w, li);
        x += w + spacing;
        g++;
      }
    });
  };

  ctx.textAlign = 'left';

  if (effect === 'none' || effect === 'typewriter') {
    const visible = p >= 1 ? totalChars : effect === 'typewriter' ? Math.floor(p * totalChars) : Math.ceil(p * totalChars);
    let lastX = lineStartX(0);
    let lastY = lineY(0);
    forEachChar((ch, g, x, y, w) => {
      if (g < visible) {
        drawGlyph(ch, x, y);
        lastX = x + w + spacing;
        lastY = y;
      }
    });
    if (effect === 'typewriter' && p < 1 && Math.floor(time * 3.5 * speed) % 2 === 0) {
      drawGlyph('▍', lastX, lastY);
    }
    return;
  }

  if (effect === 'morph') {
    const targetLines = (layer.textUppercase ? (layer.morphTarget || 'FUTURE MOTION').toUpperCase() : layer.morphTarget || 'FUTURE MOTION').split(/\r?\n/);
    const n = Math.max(lines.length, targetLines.length);
    for (let li = 0; li < n; li++) {
      const a = lines[li] || '';
      const b = targetLines[li] || '';
      const maxLen = Math.max(a.length, b.length);
      let display = '';
      for (let i = 0; i < maxLen; i++) {
        const threshold = i / Math.max(1, maxLen);
        if (p < threshold) display += a[i] || ' ';
        else if (p > threshold + 0.25) display += b[i] || ' ';
        else display += GLYPHS[Math.floor((time * 30 * speed + i * 13) % GLYPHS.length)];
      }
      display = display.replace(/\s+$/, '');
      const w = lineWidth(display);
      let x = align === 'left' ? -blockW / 2 : align === 'right' ? blockW / 2 - w : -w / 2;
      const y = -((n * lineH) / 2) + lineH * (li + 0.5);
      for (const ch of display) {
        drawGlyph(ch, x, y);
        x += cw(ch) + spacing;
      }
    }
    return;
  }

  if (effect === 'wave') {
    forEachChar((ch, g, x, y) => {
      const yOffset = Math.sin(time * 6 * speed + g * 0.5) * (fontSize * 0.22) * p;
      drawGlyph(ch, x, y + yOffset);
    });
    return;
  }

  // Per-character staggered reveal helper → local progress 0..1 for char g
  const localProgress = (g: number, window = 0.3) => {
    const charStart = (g / totalChars) * stagger;
    const span = Math.max(0.05, Math.min(1, window));
    return Math.max(0, Math.min(1, (p * (stagger + span) - charStart) / span));
  };

  if (effect === 'cascade' || effect === 'scaleIn') {
    const ease = effect === 'cascade' ? Easings.backOut : Easings.elastic;
    forEachChar((ch, g, x, y, w) => {
      const lp = localProgress(g, effect === 'cascade' ? 0.3 : 0.45);
      if (lp <= 0) return;
      const s = ease(lp);
      ctx.save();
      ctx.translate(x + w / 2, y + (effect === 'cascade' ? (1 - s) * 25 : 0));
      ctx.scale(s, s);
      ctx.globalAlpha *= Math.min(1, lp * 1.5);
      drawGlyph(ch, -w / 2, 0);
      ctx.restore();
    });
    return;
  }

  if (effect === 'fadeUp') {
    forEachChar((ch, g, x, y) => {
      const lp = localProgress(g, 0.35);
      if (lp <= 0) return;
      const e = Easings.easeOutCubic(lp);
      ctx.save();
      ctx.globalAlpha *= e;
      drawGlyph(ch, x, y + (1 - e) * fontSize * 0.6);
      ctx.restore();
    });
    return;
  }

  if (effect === 'tracking') {
    // Letters converge from wide tracking to the set spacing while fading in
    const e = Easings.expoOut(p);
    const extra = (1 - e) * fontSize * 0.6;
    lines.forEach((ln, li) => {
      const w = widths[li] + Math.max(0, ln.length - 1) * extra;
      let x = align === 'left' ? -blockW / 2 : align === 'right' ? blockW / 2 - w : -w / 2;
      const y = lineY(li);
      ctx.save();
      ctx.globalAlpha *= Math.min(1, e * 1.2);
      for (const ch of ln) {
        drawGlyph(ch, x, y);
        x += cw(ch) + spacing + extra;
      }
      ctx.restore();
    });
    return;
  }

  if (effect === 'flicker') {
    // Neon-sign style ignition: each glyph flickers until it locks on
    forEachChar((ch, g, x, y) => {
      const lp = localProgress(g, 0.4);
      if (lp <= 0) return;
      let on = 1;
      if (lp < 1) {
        const frame = Math.floor(time * 24 * speed);
        on = hash01(frame * 7.13 + g * 3.7) < 0.35 + lp * 0.6 ? 1 : 0.12;
      }
      ctx.save();
      ctx.globalAlpha *= on;
      drawGlyph(ch, x, y);
      ctx.restore();
    });
    return;
  }

  if (effect === 'neonPulse') {
    const pulse = (Math.sin(time * 5 * speed) + 1) / 2;
    ctx.save();
    ctx.shadowColor = layer.stroke || '#ec4899';
    ctx.shadowBlur = (10 + pulse * 20) * p;
    forEachChar((ch, _g, x, y) => {
      ctx.fillText(ch, x, y);
      ctx.lineWidth = 2 + pulse * 2;
      ctx.strokeStyle = layer.stroke || '#f472b6';
      ctx.strokeText(ch, x, y);
    });
    ctx.restore();
  }
}
