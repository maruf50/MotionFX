import { Layer, TimerFormat } from '@/types/motion';
import { buildCanvasFontString, loadGoogleFont } from '../fonts/googleFonts';
import { drawRoundedRect } from './shapes';
import { resolveColorOrGradient } from './gradients';

/* ==========================================================================
   Timer / countdown element.
   The shown value is a pure function of the scene time (layer start time,
   start value and speed), so playback, scrubbing and frame-exact export agree.
   ========================================================================== */

type Unit = 'd' | 'h' | 'm' | 's';
const UNIT_SECONDS: Record<Unit, number> = { d: 86400, h: 3600, m: 60, s: 1 };
const UNIT_LABELS: Record<Unit | 'cs', string> = { d: 'DAYS', h: 'HRS', m: 'MIN', s: 'SEC', cs: '' };

export interface TimerState {
  /** exact timer value in seconds */
  value: number;
  /** whole seconds on display */
  shown: number;
  /** whole seconds shown just before the last change (null at the very start) */
  prevShown: number | null;
  /** real seconds since the whole-second digits last changed */
  sinceChange: number;
  /** reached its end value */
  done: boolean;
  /** real seconds since it reached the end */
  sinceDone: number;
  /** 0..1 of the way from start to end (0 when count-up has no limit) */
  progress: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function getTimerState(layer: Layer, time: number): TimerState {
  const countdown = (layer.timerMode ?? 'countdown') === 'countdown';
  const start = Math.max(0, layer.timerStart ?? (countdown ? 10 : 0));
  const end = Math.max(0, layer.timerEnd ?? 0);
  const speed = clamp(layer.timerSpeed ?? 1, 0.01, 1000);
  const local = Math.max(0, time - (layer.startTime ?? 0));
  const run = local * speed;

  let value: number;
  let total: number; // timer seconds from start to end (0 = unlimited)
  if (countdown) {
    const stop = Math.min(end, start);
    value = Math.max(stop, start - run);
    total = start - stop;
  } else {
    const limited = end > start;
    value = limited ? Math.min(end, start + run) : start + run;
    total = limited ? end - start : 0;
  }
  const done = total > 0 ? run >= total : countdown;
  const progress = total > 0 ? clamp(run / total, 0, 1) : 0;

  const shown = countdown ? Math.ceil(value - 1e-6) : Math.floor(value + 1e-6);
  let prevShown: number | null = null;
  let sinceChange = Infinity;
  if (countdown && shown < Math.ceil(start - 1e-6)) {
    prevShown = shown + 1;
    sinceChange = local - (start - shown) / speed;
  } else if (!countdown && shown > Math.floor(start + 1e-6)) {
    prevShown = shown - 1;
    sinceChange = local - (shown - start) / speed;
  }
  const sinceDone = done ? local - total / speed : 0;
  return { value, shown, prevShown, sinceChange, done, sinceDone, progress };
}

function unitsFor(format: TimerFormat, layer: Layer): Unit[] {
  if (format === 'ss') return ['s'];
  if (format === 'mm:ss') return ['m', 's'];
  if (format === 'hh:mm:ss') return ['h', 'm', 's'];
  if (format === 'dd:hh:mm:ss') return ['d', 'h', 'm', 's'];
  const max = Math.max(layer.timerStart ?? 0, layer.timerEnd ?? 0);
  if (max >= 86400) return ['d', 'h', 'm', 's'];
  if (max >= 3600) return ['h', 'm', 's'];
  return ['m', 's'];
}

interface Segment {
  text: string;
  unit: Unit | 'cs';
}

/** Splits whole seconds (+ optional hundredths) into display groups. The first unit keeps any overflow (e.g. 125:00). */
function toSegments(whole: number, cs: number | null, units: Unit[]): Segment[] {
  let rem = Math.max(0, whole);
  const out: Segment[] = units.map((u) => {
    const v = Math.floor(rem / UNIT_SECONDS[u]);
    rem -= v * UNIT_SECONDS[u];
    return { text: String(v).padStart(2, '0'), unit: u };
  });
  if (cs !== null) out.push({ text: String(cs).padStart(2, '0'), unit: 'cs' });
  return out;
}

/** Segments for the current frame and for the moment before the last whole-second change. */
function displaySegments(layer: Layer, st: TimerState) {
  const units = unitsFor(layer.timerFormat ?? 'auto', layer);
  const countdown = (layer.timerMode ?? 'countdown') === 'countdown';
  let whole = st.shown;
  let cs: number | null = null;
  if (layer.timerShowMs) {
    const hundredths = countdown ? Math.ceil(st.value * 100 - 1e-6) : Math.floor(st.value * 100 + 1e-6);
    whole = Math.floor(hundredths / 100);
    cs = hundredths - whole * 100;
  }
  const cur = toSegments(whole, cs, units);
  const prev = st.prevShown === null ? null : toSegments(st.prevShown, cs, units);
  return { cur, prev };
}

/* ---------------- layout ---------------- */

interface Glyph {
  kind: 'digit' | 'sep';
  ch: string;
  prev: string;
  x: number; // cell centre
  w: number;
  seg: number;
}
interface Layout {
  font: string;
  F: number;
  glyphs: Glyph[];
  /** per segment: horizontal span, used for card boxes and labels */
  segs: { x0: number; x1: number; unit: Segment['unit'] }[];
  width: number;
  blockH: number;
  blockY: number; // centre of the digits block
  labelSize: number;
  labelY: number;
  baseline: number; // offset from a cell centre to the alphabetic baseline
  ringR: number;
  height: number;
}

function buildLayout(ctx: CanvasRenderingContext2D, layer: Layer, cur: Segment[], prev: Segment[] | null): Layout {
  const F = Math.max(4, layer.timerFontSize ?? 56);
  const style = layer.timerStyle ?? 'cards';
  const font = buildCanvasFontString(layer.fontFamily, F, layer.fontWeight ?? 700, undefined);
  ctx.save();
  ctx.font = font;
  let digitW = 0;
  for (let d = 0; d <= 9; d++) digitW = Math.max(digitW, ctx.measureText(String(d)).width);
  const zero = ctx.measureText('0');
  const asc = zero.actualBoundingBoxAscent || F * 0.72;
  const desc = zero.actualBoundingBoxDescent || 0;
  const colonW = ctx.measureText(':').width;
  const dotW = ctx.measureText('.').width;
  ctx.restore();

  const showLabels = (layer.timerShowLabels ?? true) && cur.some((s) => UNIT_LABELS[s.unit]);
  const labelSize = Math.max(6, F * 0.2);
  const blockH = style === 'cards' ? F * 1.3 : style === 'flip' ? F * 1.42 : F * 1.1;
  const cardPad = F * 0.18;
  const flipW = digitW + F * 0.22;
  const flipGap = F * 0.08;

  const glyphs: Glyph[] = [];
  const segs: Layout['segs'] = [];
  let x = 0;
  cur.forEach((seg, si) => {
    if (si > 0) {
      const ch = seg.unit === 'cs' ? '.' : ':';
      const w = (ch === '.' ? dotW : colonW) + F * (style === 'plain' || style === 'ring' ? 0.08 : 0.24);
      glyphs.push({ kind: 'sep', ch, prev: ch, x: x + w / 2, w, seg: -1 });
      x += w;
    }
    const x0 = x;
    if (style === 'cards') x += cardPad;
    const prevText = prev?.[si]?.text ?? seg.text;
    // digits are right-aligned against the previous value when the lengths differ (e.g. 100 → 99)
    const prevPadded = prevText.padStart(seg.text.length, ' ').slice(-seg.text.length);
    [...seg.text].forEach((ch, ci) => {
      const w = style === 'flip' ? flipW : digitW;
      if (style === 'flip' && ci > 0) x += flipGap;
      glyphs.push({ kind: 'digit', ch, prev: prevPadded[ci] ?? ch, x: x + w / 2, w, seg: si });
      x += w;
    });
    if (style === 'cards') x += cardPad;
    segs.push({ x0, x1: x, unit: seg.unit });
  });

  const width = x;
  const labelGap = F * 0.16;
  const extra = showLabels ? labelGap + labelSize : 0;
  const contentH = blockH + extra;
  const blockY = -contentH / 2 + blockH / 2;
  const labelY = blockY + blockH / 2 + labelGap + labelSize / 2;
  const ringT = Math.max(1, layer.timerRingThickness ?? 8);
  const ringR = Math.max(width, contentH) / 2 + F * 0.32 + ringT / 2;

  // centre horizontally
  const shift = -width / 2;
  glyphs.forEach((g) => (g.x += shift));
  segs.forEach((s) => {
    s.x0 += shift;
    s.x1 += shift;
  });

  return {
    font,
    F,
    glyphs,
    segs,
    width,
    blockH,
    blockY,
    labelSize,
    labelY: showLabels ? labelY : NaN,
    baseline: (asc - desc) / 2,
    ringR,
    height: style === 'ring' ? ringR * 2 + ringT : contentH,
  };
}

/** Size of the timer's content box (for selection and hit-testing). */
export function measureTimer(ctx: CanvasRenderingContext2D, layer: Layer): { width: number; height: number } {
  const units = unitsFor(layer.timerFormat ?? 'auto', layer);
  const biggest = Math.floor(Math.max(layer.timerStart ?? 0, layer.timerEnd ?? 0));
  const segs = toSegments(biggest, layer.timerShowMs ? 0 : null, units);
  const lay = buildLayout(ctx, layer, segs, null);
  const ring = (layer.timerStyle ?? 'cards') === 'ring';
  const ringT = Math.max(1, layer.timerRingThickness ?? 8);
  return {
    width: Math.ceil((ring ? lay.ringR * 2 + ringT : lay.width) + 4),
    height: Math.ceil(lay.height + 4),
  };
}

/* ---------------- drawing ---------------- */

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function drawDigitAnimated(
  ctx: CanvasRenderingContext2D,
  g: Glyph,
  cy: number,
  cellH: number,
  baseline: number,
  t: number,
  anim: 'none' | 'roll' | 'pop'
) {
  if (anim === 'none' || g.ch === g.prev || t >= 1) {
    ctx.fillText(g.ch, g.x, cy + baseline);
    return;
  }
  const e = easeOut(clamp(t, 0, 1));
  if (anim === 'roll') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(g.x - g.w / 2 - 1, cy - cellH / 2, g.w + 2, cellH);
    ctx.clip();
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * (1 - e);
    ctx.fillText(g.prev, g.x, cy + baseline - e * cellH * 0.8);
    ctx.globalAlpha = a * e;
    ctx.fillText(g.ch, g.x, cy + baseline + (1 - e) * cellH * 0.8);
    ctx.restore();
    return;
  }
  // pop
  const a = ctx.globalAlpha;
  if (t < 0.35) {
    ctx.globalAlpha = a * (1 - t / 0.35);
    ctx.fillText(g.prev, g.x, cy + baseline);
  }
  const s = 1 + 0.35 * (1 - e);
  ctx.save();
  ctx.globalAlpha = a * e;
  ctx.translate(g.x, cy);
  ctx.scale(s, s);
  ctx.fillText(g.ch, 0, baseline);
  ctx.restore();
}

/** One half of a flip card (top or bottom), squashed toward the hinge by `scaleY`. */
function drawFlipHalf(
  ctx: CanvasRenderingContext2D,
  ch: string,
  half: 'top' | 'bottom',
  g: Glyph,
  cy: number,
  h: number,
  radius: number,
  cardFill: string | CanvasGradient,
  textFill: string | CanvasGradient,
  baseline: number,
  scaleY: number,
  shade: number
) {
  if (scaleY <= 0.001) return;
  ctx.save();
  ctx.translate(g.x, cy);
  ctx.scale(1, scaleY);
  ctx.beginPath();
  if (half === 'top') ctx.rect(-g.w / 2 - 1, -h / 2 - 1, g.w + 2, h / 2 + 1);
  else ctx.rect(-g.w / 2 - 1, 0, g.w + 2, h / 2 + 1);
  ctx.clip();
  ctx.fillStyle = cardFill;
  drawRoundedRect(ctx, -g.w / 2, -h / 2, g.w, h, radius);
  ctx.fill();
  ctx.fillStyle = textFill;
  ctx.fillText(ch, 0, baseline);
  if (shade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${shade})`;
    ctx.fillRect(-g.w / 2 - 1, -h / 2 - 1, g.w + 2, h + 2);
  }
  ctx.restore();
}

export function renderTimerShape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number
) {
  if (layer.fontFamily) loadGoogleFont(layer.fontFamily);
  const st = getTimerState(layer, time);
  const { cur, prev } = displaySegments(layer, st);
  const L = buildLayout(ctx, layer, cur, prev);
  const style = layer.timerStyle ?? 'cards';
  const anim = layer.timerDigitAnim ?? 'roll';
  const countdown = (layer.timerMode ?? 'countdown') === 'countdown';
  const speed = clamp(layer.timerSpeed ?? 1, 0.01, 1000);
  const animDur = Math.min(style === 'flip' ? 0.45 : 0.35, 0.8 / speed);
  const t = st.prevShown === null ? 1 : st.sinceChange / animDur;

  const warnAt = layer.timerWarnAt ?? 0;
  const warn = countdown && warnAt > 0 && st.value <= warnAt + 1e-6;
  const digitColor = warn ? layer.timerWarnColor || '#f43f5e' : layer.timerColor || '#ffffff';
  const blink = (layer.timerEndBlink ?? false) && st.done && Math.floor(st.sinceDone * 2.5) % 2 === 1;

  const bx = -L.width / 2;
  const by = L.blockY - L.blockH / 2;
  const textFill = resolveColorOrGradient(ctx, digitColor, bx, by, L.width, L.blockH);

  ctx.save();
  ctx.font = L.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Ring: track + progress arc behind the digits
  if (style === 'ring') {
    const ringT = Math.max(1, layer.timerRingThickness ?? 8);
    const R = L.ringR;
    ctx.lineCap = 'round';
    ctx.lineWidth = ringT;
    ctx.strokeStyle = resolveColorOrGradient(ctx, layer.timerTrackColor || 'rgba(255,255,255,0.12)', -R, -R, R * 2, R * 2);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    const total = Math.max(layer.timerStart ?? 0, layer.timerEnd ?? 0);
    const frac = countdown
      ? 1 - st.progress
      : st.progress > 0 || (layer.timerEnd ?? 0) > (layer.timerStart ?? 0)
        ? st.progress
        : total > 0
          ? 0
          : (st.value % 60) / 60; // unlimited count-up: sweep once a minute
    if (frac > 0.001) {
      ctx.strokeStyle = resolveColorOrGradient(ctx, warn ? digitColor : layer.timerRingColor || layer.fill || '#8b5cf6', -R, -R, R * 2, R * 2);
      ctx.beginPath();
      ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }
  }

  if (blink) ctx.globalAlpha *= 0.25;

  // Cards: one rounded panel per group
  const radius = Math.min(layer.borderRadius ?? 12, L.blockH / 2);
  const cardColor = layer.timerCardColor || '#1c1c24';
  if (style === 'cards') {
    L.segs.forEach((s) => {
      ctx.fillStyle = resolveColorOrGradient(ctx, cardColor, s.x0, by, s.x1 - s.x0, L.blockH);
      drawRoundedRect(ctx, s.x0, by, s.x1 - s.x0, L.blockH, radius);
      ctx.fill();
    });
  }

  ctx.fillStyle = textFill;
  L.glyphs.forEach((g) => {
    if (g.kind === 'sep') {
      ctx.fillText(g.ch, g.x, L.blockY + L.baseline);
      return;
    }
    if (style === 'flip') {
      const cardFill = resolveColorOrGradient(ctx, cardColor, g.x - g.w / 2, by, g.w, L.blockH);
      const fr = Math.min(radius, g.w / 3);
      const changing = g.ch !== g.prev && t < 1;
      // new top half is always behind the flap; old bottom stays until the flap lands
      drawFlipHalf(ctx, g.ch, 'top', g, L.blockY, L.blockH, fr, cardFill, textFill, L.baseline, 1, 0);
      drawFlipHalf(ctx, changing && t < 0.5 ? g.prev : g.ch, 'bottom', g, L.blockY, L.blockH, fr, cardFill, textFill, L.baseline, 1, 0);
      if (changing) {
        const k = clamp(t, 0, 1);
        if (k < 0.5) {
          drawFlipHalf(ctx, g.prev, 'top', g, L.blockY, L.blockH, fr, cardFill, textFill, L.baseline, 1 - k * 2, k * 0.5);
        } else {
          drawFlipHalf(ctx, g.ch, 'bottom', g, L.blockY, L.blockH, fr, cardFill, textFill, L.baseline, (k - 0.5) * 2, (1 - k) * 0.5);
        }
      }
      // hinge line
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(g.x - g.w / 2, L.blockY - Math.max(0.5, L.F * 0.012), g.w, Math.max(1, L.F * 0.024));
      ctx.fillStyle = textFill;
      return;
    }
    // cents change every frame: never animate them
    const a = cur[g.seg]?.unit === 'cs' ? 'none' : anim;
    drawDigitAnimated(ctx, g, L.blockY, style === 'cards' ? L.blockH : L.F * 1.15, L.baseline, t, a);
  });

  // Unit labels
  if (!Number.isNaN(L.labelY)) {
    ctx.font = buildCanvasFontString(layer.fontFamily, L.labelSize, 600, undefined);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = resolveColorOrGradient(ctx, layer.timerLabelColor || 'rgba(255,255,255,0.55)', bx, L.labelY - L.labelSize, L.width, L.labelSize * 2);
    const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
    if ('letterSpacing' in c) c.letterSpacing = `${(L.labelSize * 0.12).toFixed(2)}px`;
    L.segs.forEach((s) => {
      const label = UNIT_LABELS[s.unit];
      if (label) ctx.fillText(label, (s.x0 + s.x1) / 2, L.labelY);
    });
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  }

  ctx.restore();
}
