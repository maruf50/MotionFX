import { Layer, LayerFilterItem } from '@/types/motion';
import { getInterpolatedValue } from '../keyframes/evaluator';

export interface FilterBounds {
  width: number;
  height: number;
}

/**
 * Master FX mix (0..1) applied on top of every filter in the stack.
 * Keyframes on the `filterIntensity` track take priority; otherwise the static `fxMix` value is used.
 */
export function getFilterMasterMix(layer: Layer, time: number): number {
  const hasKf = Boolean(layer.keyframes?.filterIntensity && layer.keyframes.filterIntensity.length > 0);
  if (hasKf) {
    return Math.max(0, Math.min(100, getInterpolatedValue(layer, 'filterIntensity', time))) / 100;
  }
  return Math.max(0, Math.min(100, layer.fxMix ?? 100)) / 100;
}

/**
 * Normalizes and extracts active filter items for a layer at the given timestamp.
 * Supports both modern multi-filter FX stack (layer.filters) and legacy single filter properties.
 */
export function getActiveFilters(layer: Layer, time: number): LayerFilterItem[] {
  if (layer.filters && Array.isArray(layer.filters) && layer.filters.length > 0) {
    const master = getFilterMasterMix(layer, time);
    if (master <= 0.001) return [];
    return layer.filters
      .filter((f) => f.enabled !== false && f.type !== 'none' && (f.intensity ?? 100) > 0)
      .map((f) => (master >= 0.999 ? f : { ...f, intensity: (f.intensity ?? 100) * master }));
  }

  // Legacy single filter properties fallback
  if (layer.filterType && layer.filterType !== 'none') {
    const rawIntensity = getInterpolatedValue(layer, 'filterIntensity', time);
    const intensity = Math.max(0, Math.min(100, rawIntensity));
    if (intensity <= 0.001) return [];

    return [
      {
        id: 'legacy_filter',
        type: layer.filterType,
        enabled: true,
        intensity,
        blurRadius: layer.filterBlurRadius,
        glowColor: layer.filterGlowColor,
        glowRadius: layer.filterGlowRadius,
        waveFrequency: layer.filterWaveFrequency,
        waveAmplitude: layer.filterWaveAmplitude,
        waveSpeed: layer.filterWaveSpeed,
        bwContrast: layer.filterBwContrast,
        glitchAmount: layer.filterGlitchAmount,
        glitchSlices: layer.filterGlitchSlices,
        glitchSpeed: layer.filterGlitchSpeed,
        noiseDensity: layer.filterNoiseDensity,
        noiseColor: layer.filterNoiseColor,
        shatterPieces: layer.filterShatterPieces,
        shatterSpread: layer.filterShatterSpread,
        wobbleAmount: layer.filterWobbleAmount,
        wobbleSpeed: layer.filterWobbleSpeed,
      },
    ];
  }

  return [];
}

/** Filters implemented with the native canvas `ctx.filter` string (cheap, no offscreen buffer). */
function getCssFilterString(filter: LayerFilterItem, layer: Layer, intensity: number, time: number): string | null {
  switch (filter.type) {
    case 'blur': {
      const maxRadius = filter.blurRadius ?? layer.filterBlurRadius ?? 20;
      return `blur(${Math.max(0, maxRadius * intensity).toFixed(1)}px)`;
    }
    case 'blackAndWhite': {
      const contrast = filter.bwContrast ?? layer.filterBwContrast ?? 100;
      const brightness = filter.bwBrightness ?? 100;
      const c = 100 + (contrast - 100) * intensity;
      const b = 100 + (brightness - 100) * intensity;
      return `grayscale(${Math.round(intensity * 100)}%) contrast(${c.toFixed(0)}%) brightness(${b.toFixed(0)}%)`;
    }
    case 'colorAdjust': {
      const br = 100 + ((filter.adjBrightness ?? 100) - 100) * intensity;
      const ct = 100 + ((filter.adjContrast ?? 100) - 100) * intensity;
      const sat = 100 + ((filter.adjSaturation ?? 100) - 100) * intensity;
      const hue = (filter.adjHue ?? 0) * intensity;
      return `brightness(${br.toFixed(0)}%) contrast(${ct.toFixed(0)}%) saturate(${sat.toFixed(0)}%) hue-rotate(${hue.toFixed(1)}deg)`;
    }
    case 'sepia':
      return `sepia(${Math.round(intensity * 100)}%)`;
    case 'invert':
      return `invert(${Math.round(intensity * 100)}%)`;
    case 'hueCycle': {
      const speed = filter.hueSpeed ?? 6;
      const deg = (time * speed * 30) % 360;
      return `hue-rotate(${(deg * intensity).toFixed(1)}deg)`;
    }
    default:
      return null;
  }
}

/** Extra room needed around the content for displacement-type filters. */
function getFilterPadding(filter: LayerFilterItem): number {
  switch (filter.type) {
    case 'wave':
      return (filter.waveAmplitude ?? 16) + 20;
    case 'glitch':
      return (filter.glitchAmount ?? 18) * 2 + 20;
    case 'shatter':
      return (filter.shatterSpread ?? 60) * 2 + 40;
    case 'wobble':
      return (filter.wobbleAmount ?? 12) * 4 + 20;
    case 'rgbSplit':
      return (filter.splitAmount ?? 8) + 20;
    case 'glow':
      return (filter.glowRadius ?? 24) * 2 + 20;
    case 'longShadow':
      return (filter.longShadowLength ?? 60) + 20;
    case 'outline':
      return (filter.outlineWidth ?? 4) + 20;
    case 'dropShadow':
      return Math.max(Math.abs(filter.shadowOffsetX ?? 8), Math.abs(filter.shadowOffsetY ?? 12)) + (filter.shadowBlur ?? 18) * 2 + 20;
    default:
      return 40;
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/**
 * Returns a copy of `src` keeping only the colour channels in `tint` (e.g. #ff0000 = red channel).
 */
function channelCopy(src: HTMLCanvasElement, tint: string): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const cx = c.getContext('2d');
  if (!cx) return src;
  cx.drawImage(src, 0, 0);
  cx.globalCompositeOperation = 'multiply';
  cx.fillStyle = tint;
  cx.fillRect(0, 0, c.width, c.height);
  cx.globalCompositeOperation = 'destination-in';
  cx.drawImage(src, 0, 0);
  return c;
}

/**
 * Builds an RGB-split (chromatic aberration) version of `src` offset by (dx, dy).
 */
function rgbSplitCanvas(src: HTMLCanvasElement, dx: number, dy: number): HTMLCanvasElement {
  const red = channelCopy(src, '#ff0000');
  const cyan = channelCopy(src, '#00ffff');
  const out = makeCanvas(src.width, src.height);
  const ox = out.getContext('2d');
  if (!ox) return src;
  ox.drawImage(red, dx, dy);
  ox.globalCompositeOperation = 'lighter';
  ox.drawImage(cyan, -dx, -dy);
  return out;
}

/** Solid-colour silhouette of `src` (keeps alpha, replaces colour). */
function silhouette(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const cx = c.getContext('2d');
  if (!cx) return src;
  cx.drawImage(src, 0, 0);
  cx.globalCompositeOperation = 'source-in';
  cx.fillStyle = color;
  cx.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Cheap deterministic hash → [0, 1). */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Applies a single filter pass from a source renderer to a target canvas context.
 */
function applySingleFilterPass(
  targetCtx: CanvasRenderingContext2D,
  filter: LayerFilterItem,
  layer: Layer,
  time: number,
  bounds: FilterBounds,
  renderSource: (ctx: CanvasRenderingContext2D) => void
) {
  const intensity = Math.max(0, Math.min(100, filter.intensity ?? 100)) / 100;
  if (intensity <= 0.001 || filter.type === 'none') {
    renderSource(targetCtx);
    return;
  }

  const fType = filter.type;
  const baseAlpha = targetCtx.globalAlpha;

  // Native ctx.filter based effects
  const css = getCssFilterString(filter, layer, intensity, time);
  if (css) {
    targetCtx.save();
    const existing = targetCtx.filter && targetCtx.filter !== 'none' ? targetCtx.filter + ' ' : '';
    targetCtx.filter = `${existing}${css}`;
    renderSource(targetCtx);
    targetCtx.restore();
    return;
  }

  // Strobe: flashing opacity (no buffer needed)
  if (fType === 'strobe') {
    const rate = Math.max(0.5, filter.strobeRate ?? 6);
    const minOp = Math.max(0, Math.min(100, filter.strobeMinOpacity ?? 0)) / 100;
    const on = Math.floor(time * rate * 2) % 2 === 0;
    targetCtx.save();
    if (!on) targetCtx.globalAlpha = baseAlpha * (1 - intensity * (1 - minOp));
    renderSource(targetCtx);
    targetCtx.restore();
    return;
  }

  // Everything else needs an offscreen buffer
  if (typeof document === 'undefined') {
    renderSource(targetCtx);
    return;
  }

  const padding = getFilterPadding(filter);
  const rawW = Math.min(8192, Math.max(64, bounds.width) + padding * 2);
  const rawH = Math.min(8192, Math.max(64, bounds.height) + padding * 2);

  const offscreen = makeCanvas(rawW, rawH);
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) {
    renderSource(targetCtx);
    return;
  }

  // Render previous pass centered in offscreen buffer
  offCtx.save();
  offCtx.translate(rawW / 2, rawH / 2);
  renderSource(offCtx);
  offCtx.restore();

  // Glow (soft bloom from a single composited buffer)
  if (fType === 'glow') {
    const glowColor = filter.glowColor || layer.filterGlowColor || layer.fill || '#a855f7';
    const radius = (filter.glowRadius ?? layer.filterGlowRadius ?? 24) * intensity;
    const passes = Math.max(1, Math.min(3, Math.round(filter.glowStrength ?? 2)));
    targetCtx.save();
    targetCtx.shadowColor = glowColor;
    for (let i = 0; i < passes; i++) {
      targetCtx.shadowBlur = radius * (1 + i * 0.6);
      targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    }
    targetCtx.restore();
    return;
  }

  // Drop Shadow
  if (fType === 'dropShadow') {
    targetCtx.save();
    targetCtx.shadowColor = filter.shadowColor || 'rgba(0,0,0,0.6)';
    targetCtx.shadowBlur = (filter.shadowBlur ?? 18) * intensity;
    targetCtx.shadowOffsetX = (filter.shadowOffsetX ?? 8) * intensity;
    targetCtx.shadowOffsetY = (filter.shadowOffsetY ?? 12) * intensity;
    targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    targetCtx.restore();
    return;
  }

  // Shine: a glossy light band sweeping across the layer (clipped to its pixels)
  if (fType === 'shine') {
    const interval = Math.max(0.3, filter.shineInterval ?? 2.5);
    const sweep = Math.min(interval, 0.9);
    const local = time % interval;
    targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    if (local > sweep) return;
    const prog = local / sweep;
    const bandW = (filter.shineWidth ?? 60) * Math.max(0.3, intensity);
    const ang = ((filter.shineAngle ?? 20) * Math.PI) / 180;
    const travel = rawW + rawH;
    const cx = -travel / 2 + prog * travel;
    const tmp = makeCanvas(rawW, rawH);
    const tc = tmp.getContext('2d');
    if (!tc) return;
    tc.drawImage(offscreen, 0, 0);
    tc.globalCompositeOperation = 'source-atop';
    tc.translate(rawW / 2, rawH / 2);
    tc.rotate(ang);
    const grd = tc.createLinearGradient(cx - bandW / 2, 0, cx + bandW / 2, 0);
    const col = filter.shineColor || 'rgba(255,255,255,0.85)';
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, col);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    tc.fillStyle = grd;
    tc.fillRect(cx - bandW / 2, -travel, bandW, travel * 2);
    targetCtx.save();
    targetCtx.globalAlpha = baseAlpha * Math.min(1, intensity * 1.2);
    targetCtx.drawImage(tmp, -rawW / 2, -rawH / 2);
    targetCtx.restore();
    return;
  }

  // Long Shadow: flat-design extruded shadow
  if (fType === 'longShadow') {
    const len = (filter.longShadowLength ?? 60) * intensity;
    const ang = ((filter.longShadowAngle ?? 45) * Math.PI) / 180;
    const sil = silhouette(offscreen, filter.longShadowColor || 'rgba(0,0,0,0.35)');
    const steps = Math.max(1, Math.min(90, Math.round(len)));
    const fadeOut = filter.longShadowFade !== false;
    targetCtx.save();
    for (let i = steps; i >= 1; i--) {
      const d = (i / steps) * len;
      targetCtx.globalAlpha = baseAlpha * (fadeOut ? 1 - i / (steps + 1) : 1) * 0.5;
      targetCtx.drawImage(sil, -rawW / 2 + Math.cos(ang) * d, -rawH / 2 + Math.sin(ang) * d);
    }
    targetCtx.restore();
    targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    return;
  }

  // Outline: solid stroke around the layer's silhouette (great for text & stickers)
  if (fType === 'outline') {
    const w = Math.max(0.5, (filter.outlineWidth ?? 4) * intensity);
    const sil = silhouette(offscreen, filter.outlineColor || '#ffffff');
    const dirs = 16;
    for (let i = 0; i < dirs; i++) {
      const a = (i / dirs) * Math.PI * 2;
      targetCtx.drawImage(sil, -rawW / 2 + Math.cos(a) * w, -rawH / 2 + Math.sin(a) * w);
    }
    targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    return;
  }

  // Pixelate (mosaic)
  if (fType === 'pixelate') {
    const size = Math.max(1, 1 + ((filter.pixelSize ?? 10) - 1) * intensity);
    const sw = Math.max(1, Math.round(rawW / size));
    const sh = Math.max(1, Math.round(rawH / size));
    const small = makeCanvas(sw, sh);
    const sCtx = small.getContext('2d');
    if (sCtx) {
      sCtx.imageSmoothingEnabled = true;
      sCtx.drawImage(offscreen, 0, 0, sw, sh);
      targetCtx.save();
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(small, -rawW / 2, -rawH / 2, rawW, rawH);
      targetCtx.restore();
    }
    return;
  }

  // RGB Split (chromatic aberration)
  if (fType === 'rgbSplit') {
    let amount = (filter.splitAmount ?? 8) * intensity;
    if (filter.splitAnimated) amount *= 0.55 + 0.45 * Math.sin(time * 9) * Math.cos(time * 3.7);
    const ang = ((filter.splitAngle ?? 0) * Math.PI) / 180;
    const split = rgbSplitCanvas(offscreen, Math.cos(ang) * amount, Math.sin(ang) * amount);
    targetCtx.drawImage(split, -rawW / 2, -rawH / 2);
    return;
  }

  // Wave Filter (sine wave strip slicing)
  if (fType === 'wave') {
    const slices = 32;
    const vertical = filter.waveDirection === 'vertical';
    const freq = (filter.waveFrequency ?? layer.filterWaveFrequency ?? 6) * 0.025;
    const amp = (filter.waveAmplitude ?? layer.filterWaveAmplitude ?? 16) * intensity;
    const speed = filter.waveSpeed ?? layer.filterWaveSpeed ?? 4;

    targetCtx.save();
    if (!vertical) {
      const sliceH = rawH / slices;
      for (let i = 0; i < slices; i++) {
        const sy = i * sliceH;
        const off = Math.sin(sy * freq + time * speed) * amp;
        targetCtx.drawImage(offscreen, 0, sy, rawW, sliceH + 1, -rawW / 2 + off, -rawH / 2 + sy, rawW, sliceH + 1);
      }
    } else {
      const sliceW = rawW / slices;
      for (let i = 0; i < slices; i++) {
        const sx = i * sliceW;
        const off = Math.sin(sx * freq + time * speed) * amp;
        targetCtx.drawImage(offscreen, sx, 0, sliceW + 1, rawH, -rawW / 2 + sx, -rawH / 2 + off, sliceW + 1, rawH);
      }
    }
    targetCtx.restore();
    return;
  }

  // Glitch Filter (slice jitter & optional RGB channel split)
  if (fType === 'glitch') {
    const numSlices = filter.glitchSlices ?? layer.filterGlitchSlices ?? 10;
    const sliceH = rawH / numSlices;
    const maxShift = (filter.glitchAmount ?? layer.filterGlitchAmount ?? 18) * intensity;
    const speed = filter.glitchSpeed ?? layer.filterGlitchSpeed ?? 14;
    const rgb = filter.glitchRgb !== false;
    const burst = Math.abs(Math.sin(time * speed * 0.37));
    const source = rgb && burst > 0.6 ? rgbSplitCanvas(offscreen, maxShift * 0.35, 0) : offscreen;

    targetCtx.save();
    for (let i = 0; i < numSlices; i++) {
      const sy = i * sliceH;
      const noise = Math.sin(time * speed + i * 29.3) * Math.cos(time * (speed * 0.7) + i * 11.7);
      const isGlitching = Math.abs(noise) > 0.35;
      const shiftX = isGlitching ? noise * maxShift : 0;
      targetCtx.drawImage(source, 0, sy, rawW, sliceH, -rawW / 2 + shiftX, -rawH / 2 + sy, rawW, sliceH);
    }
    targetCtx.restore();
    return;
  }

  // Wobble Filter (organic jelly bounce / skew)
  if (fType === 'wobble') {
    const speed = filter.wobbleSpeed ?? layer.filterWobbleSpeed ?? 6;
    const amount = (filter.wobbleAmount ?? layer.filterWobbleAmount ?? 12) * intensity;
    const rot = Math.sin(time * speed) * (amount * 0.015);
    const scaleX = 1 + Math.sin(time * (speed * 1.4)) * (amount * 0.012);
    const scaleY = 1 + Math.cos(time * (speed * 1.4)) * (amount * 0.012);

    targetCtx.save();
    targetCtx.rotate(rot);
    targetCtx.scale(scaleX, scaleY);
    targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    targetCtx.restore();
    return;
  }

  // Shatter Filter (fragmented shards dispersing from center)
  if (fType === 'shatter') {
    const pieces = Math.max(4, Math.min(64, filter.shatterPieces ?? layer.filterShatterPieces ?? 16));
    const cols = Math.max(2, Math.round(Math.sqrt(pieces)));
    const rows = Math.max(2, Math.round(pieces / cols));
    const pieceW = rawW / cols;
    const pieceH = rawH / rows;
    const spread = (filter.shatterSpread ?? layer.filterShatterSpread ?? 60) * intensity;
    const spin = (filter.shatterRotation ?? 50) / 50;
    const total = rows * cols;

    targetCtx.save();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const sx = c * pieceW;
        const sy = r * pieceH;
        const pcx = sx + pieceW / 2 - rawW / 2;
        const pcy = sy + pieceH / 2 - rawH / 2;
        const dist = Math.hypot(pcx, pcy) || 1;
        const dirX = pcx / dist;
        const dirY = pcy / dist;

        const pieceOffset = spread * (0.8 + hash01(idx) * 0.8);
        const rot = (hash01(idx + 91) - 0.5) * 1.2 * intensity * spin;

        targetCtx.save();
        targetCtx.translate(pcx + dirX * pieceOffset, pcy + dirY * pieceOffset);
        targetCtx.rotate(rot);
        targetCtx.globalAlpha = baseAlpha * Math.max(0, 1 - intensity * 0.4 * (idx / total + 0.5));
        targetCtx.drawImage(offscreen, sx, sy, pieceW, pieceH, -pieceW / 2, -pieceH / 2, pieceW, pieceH);
        targetCtx.restore();
      }
    }
    targetCtx.restore();
    return;
  }

  // Noise Filter (film grain clipped to the layer's own pixels)
  if (fType === 'noise') {
    const grain = makeCanvas(rawW, rawH);
    const gCtx = grain.getContext('2d');
    targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
    if (!gCtx) return;

    gCtx.drawImage(offscreen, 0, 0);
    gCtx.globalCompositeOperation = 'source-atop';
    const density = Math.round((filter.noiseDensity ?? layer.filterNoiseDensity ?? 50) * 12);
    const size = Math.max(1, filter.noiseSize ?? 2);
    const isColor = Boolean(filter.noiseColor ?? layer.filterNoiseColor);
    const seedT = filter.noiseAnimated === false ? 0 : Math.floor(time * 24);
    const palette = isColor ? ['#ff0055', '#00e5ff', '#ffe600'] : ['#ffffff', '#000000'];
    for (let i = 0; i < density; i++) {
      const rx = hash01(i * 3.1 + seedT * 17.7) * rawW;
      const ry = hash01(i * 7.3 + seedT * 5.9 + 13) * rawH;
      gCtx.fillStyle = palette[i % palette.length];
      gCtx.fillRect(rx, ry, size, size);
    }
    targetCtx.save();
    targetCtx.globalAlpha = baseAlpha * 0.45 * intensity;
    targetCtx.drawImage(grain, -rawW / 2, -rawH / 2);
    targetCtx.restore();
    return;
  }

  // Fallback
  targetCtx.drawImage(offscreen, -rawW / 2, -rawH / 2);
}

/**
 * Applies a top-level canvas post-processing filter pipeline to a layer rendering block.
 * Executes multiple layered filter effects in sequence (FX Stack). Filter 0 is applied first.
 */
export function applyLayerFilter(
  mainCtx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  renderContent: (ctx: CanvasRenderingContext2D) => void,
  bounds?: FilterBounds
) {
  const activeFilters = getActiveFilters(layer, time);

  if (activeFilters.length === 0) {
    renderContent(mainCtx);
    return;
  }

  const b: FilterBounds = bounds ?? {
    width: Math.max(160, layer.width || 200),
    height: Math.max(160, layer.height || 200),
  };

  // Each pass must fit everything the inner passes may have displaced outward
  const passBounds: FilterBounds[] = [];
  let grow = 0;
  for (let i = 0; i < activeFilters.length; i++) {
    passBounds.push({ width: b.width + grow * 2, height: b.height + grow * 2 });
    grow += getFilterPadding(activeFilters[i]);
  }

  // Recursive composition from filter 0 to filter N - 1
  function executePass(target: CanvasRenderingContext2D, index: number) {
    if (index < 0) {
      renderContent(target);
      return;
    }
    const currentFilter = activeFilters[index];
    applySingleFilterPass(target, currentFilter, layer, time, passBounds[index], (src) => {
      executePass(src, index - 1);
    });
  }

  executePass(mainCtx, activeFilters.length - 1);
}
