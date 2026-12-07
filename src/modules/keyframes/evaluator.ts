import { AnimatableProp, Keyframe, Layer, TransformState } from '@/types/motion';
import { Easings } from '../easing/easings';

export function uid(prefix: string = 'lyr'): string {
  return `${prefix}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Evaluates an animatable property value at time `t` (in seconds)
 * using the layer's configured easing interpolation.
 */
export function getInterpolatedValue(layer: Layer, prop: AnimatableProp, t: number): number {
  const kfs = layer.keyframes?.[prop];
  if (!kfs || kfs.length === 0) {
    if (prop === 'scaleX' || prop === 'scaleY' || prop === 'opacity') {
      return (layer[prop] as number | undefined) ?? 1;
    }
    if (prop === 'barPercentage') {
      return (layer.barPercentage as number | undefined) ?? 75;
    }
    if (prop === 'branchGrowth') {
      const raw = layer.branchGrowth;
      if (raw === undefined) return 100;
      return raw <= 1 && raw > 0 ? raw * 100 : raw;
    }
    if (prop === 'followerProgress') {
      return (layer.followerProgress as number | undefined) ?? 100;
    }
    if (prop === 'arrayProgress') {
      return (layer.arrayProgress as number | undefined) ?? 100;
    }
    if (prop === 'cardProgress') {
      return (layer.cardProgress as number | undefined) ?? 100;
    }
    if (prop === 'cardFocus') {
      return (layer.cardFocus as number | undefined) ?? 1;
    }
    if (prop === 'pathDrawProgress') {
      return (layer.pathDrawProgress as number | undefined) ?? 100;
    }
    if (prop === 'buttonProgress') {
      return (layer.buttonProgress as number | undefined) ?? 100;
    }
    if (prop === 'cursorProgress') {
      return (layer.cursorProgress as number | undefined) ?? 100;
    }
    if (prop === 'textProgress') {
      return (layer.textProgress as number | undefined) ?? 100;
    }
    if (prop === 'filterIntensity') {
      return (layer.filterIntensity as number | undefined) ?? 100;
    }
    if (prop === 'graphProgress') {
      return (layer.graphProgress as number | undefined) ?? 100;
    }
    if (prop === 'audioVolume') {
      return (layer.audioVolume as number | undefined) ?? 80;
    }
    if (prop === 'audioPitch') {
      return (layer.audioPitch as number | undefined) ?? 1.0;
    }
    if (prop === 'loopSpeed') {
      return (layer.loopSpeed as number | undefined) ?? 1;
    }
    if (prop === 'loopAmount') {
      return (layer.loopAmount as number | undefined) ?? 100;
    }
    return (layer[prop] as number | undefined) ?? 0;
  }
  if (kfs.length === 1 || t <= kfs[0].time) return kfs[0].value;
  if (t >= kfs[kfs.length - 1].time) return kfs[kfs.length - 1].value;

  for (let i = 0; i < kfs.length - 1; i++) {
    const k1 = kfs[i];
    const k2 = kfs[i + 1];
    if (t >= k1.time && t <= k2.time) {
      const span = k2.time - k1.time;
      if (span <= 0.0001) return k2.value;
      const rawProgress = (t - k1.time) / span;
      // Per-keyframe easing (set by motion presets / keyframe inspector) overrides the layer curve
      const easeFn = (k1.easing && Easings[k1.easing]) || Easings[layer.easing] || Easings.easeOutCubic;
      const easedProgress = easeFn(Math.max(0, Math.min(1, rawProgress)));
      return k1.value + (k2.value - k1.value) * easedProgress;
    }
  }

  return kfs[kfs.length - 1].value;
}

/**
 * Returns the full 2D transform state for a layer at timestamp `t`.
 * Applies top-level Fade In/Out and Scale In/Out transitions without modifying
 * or overwriting the layer's normal keyframes.
 */
/**
 * Returns the raw keyframed/base transform values at `t`, WITHOUT the top-level
 * transitions (fade/scale/slide) or procedural wiggle. Use this for inspector
 * display and for baking keyframes so transition multipliers never get baked in.
 */
export function getBaseTransformAtTime(layer: Layer, t: number): TransformState {
  return {
    x: getInterpolatedValue(layer, 'x', t),
    y: getInterpolatedValue(layer, 'y', t),
    scaleX: getInterpolatedValue(layer, 'scaleX', t),
    scaleY: getInterpolatedValue(layer, 'scaleY', t),
    rotation: getInterpolatedValue(layer, 'rotation', t),
    opacity: Math.max(0, Math.min(1, getInterpolatedValue(layer, 'opacity', t))),
  };
}

/**
 * Smooth deterministic 1D noise in [-1, 1] built from incommensurate sines.
 */
function smoothNoise(t: number, seed: number): number {
  return (
    Math.sin(t * 1.0 + seed * 1.7) * 0.5 +
    Math.sin(t * 2.31 + seed * 3.1) * 0.3 +
    Math.sin(t * 4.79 + seed * 5.3) * 0.2
  );
}

function hashSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 1000) / 10;
}

export function getLayerTransformAtTime(layer: Layer, t: number): TransformState {
  let x = getInterpolatedValue(layer, 'x', t);
  let y = getInterpolatedValue(layer, 'y', t);
  let scaleX = getInterpolatedValue(layer, 'scaleX', t);
  let scaleY = getInterpolatedValue(layer, 'scaleY', t);
  let rotation = getInterpolatedValue(layer, 'rotation', t);
  let opacity = Math.max(0, Math.min(1, getInterpolatedValue(layer, 'opacity', t)));

  const start = layer.startTime ?? 0;
  const end = layer.endTime ?? 5.0;
  const layerSpan = Math.max(0.001, end - start);
  const transitionEase =
    (layer.fadeEasing && Easings[layer.fadeEasing]) || Easings[layer.easing] || Easings.easeOutCubic;

  // 1. Top-Level Fade In / Out Transition (modulates opacity without touching keyframes)
  if (layer.fadeInOut) {
    const fadeDur = Math.min(layer.fadeDuration ?? 0.5, layerSpan / 2);
    if (fadeDur > 0) {
      const tRel = t - start;
      const tFromEnd = end - t;
      const easeFn = transitionEase;

      let factorIn = 1.0;
      let factorOut = 1.0;

      if (!layer.fadeOutOnly && tRel >= 0 && tRel < fadeDur) {
        factorIn = easeFn(Math.max(0, Math.min(1, tRel / fadeDur)));
      }
      if (!layer.fadeInOnly && tFromEnd >= 0 && tFromEnd < fadeDur) {
        factorOut = easeFn(Math.max(0, Math.min(1, tFromEnd / fadeDur)));
      }

      const fadeMultiplier = Math.max(0, Math.min(1, factorIn * factorOut));
      opacity = opacity * fadeMultiplier;
    }
  }

  // 2. Top-Level Scale In / Out Transition (modulates scale without touching keyframes)
  if (layer.scaleInOut) {
    const scaleDur = Math.min(layer.scaleDuration ?? 0.5, layerSpan / 2);
    const startVal = layer.scaleStartValue ?? 0;
    if (scaleDur > 0) {
      const tRel = t - start;
      const tFromEnd = end - t;
      const easeFn = transitionEase;

      let factorIn = 1.0;
      let factorOut = 1.0;

      if (!layer.scaleOutOnly && tRel >= 0 && tRel < scaleDur) {
        const p = easeFn(Math.max(0, Math.min(1, tRel / scaleDur)));
        factorIn = startVal + (1.0 - startVal) * p;
      }
      if (!layer.scaleInOnly && tFromEnd >= 0 && tFromEnd < scaleDur) {
        const p = easeFn(Math.max(0, Math.min(1, tFromEnd / scaleDur)));
        factorOut = startVal + (1.0 - startVal) * p;
      }

      const scaleMultiplier = Math.max(0, factorIn * factorOut);
      scaleX = scaleX * scaleMultiplier;
      scaleY = scaleY * scaleMultiplier;
    }
  }

  // 3. Top-Level Slide In / Out Transition (offsets position without touching keyframes)
  if (layer.slideInOut) {
    const slideDur = Math.min(layer.slideDuration ?? 0.5, layerSpan / 2);
    const dist = layer.slideDistance ?? 120;
    const dir = layer.slideDirection ?? 'up';
    const vx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const vy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    if (slideDur > 0) {
      const tRel = t - start;
      const tFromEnd = end - t;
      let offset = 0;
      // Slide in: start displaced opposite to travel direction and arrive at rest
      if (!layer.slideOutOnly && tRel >= 0 && tRel < slideDur) {
        offset = -(1 - transitionEase(Math.max(0, Math.min(1, tRel / slideDur)))) * dist;
      }
      // Slide out: continue travelling in the direction while leaving
      if (!layer.slideInOnly && tFromEnd >= 0 && tFromEnd < slideDur) {
        offset += (1 - transitionEase(Math.max(0, Math.min(1, tFromEnd / slideDur)))) * dist;
      }
      x += vx * offset;
      y += vy * offset;
    }
  }

  // 4. Looping behaviours (pulse, float, spin, ...) — ambient motion with zero keyframes
  const loop = layer.loopBehavior;
  if (loop && loop !== 'none') {
    // Strength may be keyframed; negative reverses spin / orbit direction
    const rawAmount = getInterpolatedValue(layer, 'loopAmount', t) / 100;
    const a = Math.abs(rawAmount);
    const dir = rawAmount < 0 ? -1 : 1;
    // Cycles completed so far: speed integrated over time, so keyframed speed changes stay smooth
    const cycles = loopCycles(layer, start, t);
    const ph = cycles * Math.PI * 2; // radians
    switch (loop) {
      case 'pulse': {
        const k = 1 + Math.sin(ph) * 0.08 * a;
        scaleX *= k;
        scaleY *= k;
        break;
      }
      case 'breathe': {
        const k = 1 + Math.sin(ph) * 0.035 * a;
        scaleX *= k;
        scaleY *= k;
        opacity *= 1 - (0.5 - Math.sin(ph) * 0.5) * 0.35 * Math.min(1, a);
        break;
      }
      case 'float':
        y += Math.sin(ph) * 10 * a;
        rotation += Math.sin(ph * 0.5) * 2 * a;
        break;
      case 'spin':
        rotation += cycles * 360 * (a === 0 ? 0 : dir);
        break;
      case 'swing':
        rotation += Math.sin(ph) * 14 * a;
        break;
      case 'bounce':
        y -= Math.abs(Math.sin(ph / 2)) * 26 * a;
        break;
      case 'shake':
        x += Math.sin(ph * 7.3) * 5 * a;
        y += Math.sin(ph * 5.1 + 1.3) * 2.5 * a;
        rotation += Math.sin(ph * 6.1) * 1.5 * a;
        break;
      case 'orbit':
        x += Math.cos(ph) * 24 * a;
        y += Math.sin(ph * dir) * 24 * a;
        break;
      case 'blink':
        opacity *= Math.sin(ph) > -0.6 ? 1 : 1 - Math.min(1, a);
        break;
      case 'heartbeat': {
        const c = cycles % 1;
        const beat = (x0: number) => Math.max(0, 1 - Math.abs(c - x0) / 0.08);
        const k = 1 + (beat(0.1) * 0.12 + beat(0.3) * 0.08) * a;
        scaleX *= k;
        scaleY *= k;
        break;
      }
      case 'jelly': {
        const k = Math.sin(ph) * 0.08 * a;
        scaleX *= 1 + k;
        scaleY *= 1 - k;
        break;
      }
    }
  }

  // 5. Procedural Wiggle (organic hand-held / jitter motion)
  if (layer.wiggleEnabled) {
    const freq = Math.max(0.05, layer.wiggleFrequency ?? 2);
    const seed = layer.wiggleSeed ?? hashSeed(layer.id || 'x');
    const tt = t * freq * Math.PI;
    const amt = layer.wiggleAmount ?? 12;
    x += smoothNoise(tt, seed) * amt;
    y += smoothNoise(tt, seed + 17.3) * amt;
    const rotAmt = layer.wiggleRotation ?? 0;
    if (rotAmt) rotation += smoothNoise(tt, seed + 41.9) * rotAmt;
    const sclAmt = (layer.wiggleScale ?? 0) / 100;
    if (sclAmt) {
      const k = 1 + smoothNoise(tt, seed + 73.1) * sclAmt;
      scaleX *= k;
      scaleY *= k;
    }
  }

  return {
    x,
    y,
    scaleX,
    scaleY,
    rotation,
    opacity,
  };
}

/**
 * Checks whether candidateParentId is a descendant of layerId (to prevent cycles).
 */
export function isDescendantOf(
  candidateParentId: string,
  layerId: string,
  allLayers: Layer[]
): boolean {
  if (candidateParentId === layerId) return true;
  let current = allLayers.find((l) => l.id === candidateParentId);
  const visited = new Set<string>();
  while (current && current.parentId) {
    if (current.parentId === layerId) return true;
    if (visited.has(current.parentId)) break;
    visited.add(current.parentId);
    current = allLayers.find((l) => l.id === current?.parentId);
  }
  return false;
}

/**
 * Returns the hierarchical World 2D transform for a layer at timestamp `t`,
 * composing through all ancestor parents up the chain.
 */
export function getLayerWorldTransformAtTime(
  layer: Layer,
  allLayers: Layer[],
  t: number,
  visited: Set<string> = new Set()
): TransformState {
  const localTr = getLayerTransformAtTime(layer, t);
  if (!layer.parentId || visited.has(layer.id)) {
    return localTr;
  }

  const parent = allLayers.find((l) => l.id === layer.parentId);
  if (!parent || parent.id === layer.id) {
    return localTr;
  }

  visited.add(layer.id);
  const parentWorldTr = getLayerWorldTransformAtTime(parent, allLayers, t, visited);

  // Compose transforms: ParentWorld * ChildLocal
  const rad = (parentWorldTr.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const scaledX = localTr.x * parentWorldTr.scaleX;
  const scaledY = localTr.y * parentWorldTr.scaleY;

  const worldX = parentWorldTr.x + (scaledX * cos - scaledY * sin);
  const worldY = parentWorldTr.y + (scaledX * sin + scaledY * cos);
  const worldScaleX = parentWorldTr.scaleX * localTr.scaleX;
  const worldScaleY = parentWorldTr.scaleY * localTr.scaleY;
  const worldRotation = parentWorldTr.rotation + localTr.rotation;
  const worldOpacity = Math.max(0, Math.min(1, parentWorldTr.opacity * localTr.opacity));

  return {
    x: worldX,
    y: worldY,
    scaleX: worldScaleX,
    scaleY: worldScaleY,
    rotation: worldRotation,
    opacity: worldOpacity,
  };
}

/**
 * Sets or updates a keyframe at time `t` with snapping (0.05s increments).
 */
export function setOrUpdateKeyframe(
  layer: Layer,
  prop: AnimatableProp,
  time: number,
  value: number
): Layer {
  const roundedTime = Math.round(time * 20) / 20; // 0.05s precision
  const list = [...(layer.keyframes?.[prop] || [])];
  const existingIdx = list.findIndex(k => Math.abs(k.time - roundedTime) < 0.04);

  if (existingIdx !== -1) {
    list[existingIdx] = { ...list[existingIdx], time: roundedTime, value };
  } else {
    // If keyframes were empty and time > 0.05s, anchor at time 0 with layer's base value
    if (list.length === 0 && roundedTime > 0.05) {
      const baseVal = getInterpolatedValue(layer, prop, 0);
      list.push({ time: 0, value: baseVal });
    }
    list.push({ time: roundedTime, value });
    list.sort((a, b) => a.time - b.time);
  }

  return {
    ...layer,
    [prop]: value,
    keyframes: {
      ...layer.keyframes,
      [prop]: list,
    },
  };
}

/**
 * Removes a keyframe at `index` on `prop`. Allows removing down to 0 keyframes.
 */
export function removeKeyframeAtIndex(
  layer: Layer,
  prop: AnimatableProp,
  index: number
): Layer {
  const list = [...(layer.keyframes?.[prop] || [])];
  if (index < 0 || index >= list.length) return layer;
  const removedVal = list[index].value;
  list.splice(index, 1);
  return {
    ...layer,
    [prop]: list.length > 0 ? (layer[prop] ?? list[0].value) : removedVal,
    keyframes: {
      ...layer.keyframes,
      [prop]: list,
    },
  };
}

/**
 * Helper to count total keyframes on a layer across all properties.
 */
export function countTotalKeyframes(layer: Layer): number {
  return Object.values(layer.keyframes || {}).reduce((acc, arr) => acc + (arr?.length ?? 0), 0);
}

/**
 * Checks if a keyframe exists around `time` on a specific track.
 */
export function hasKeyframeAtTime(
  layer: Layer,
  prop: AnimatableProp,
  time: number,
  tolerance = 0.04
): boolean {
  return layer.keyframes[prop]?.some(k => Math.abs(k.time - time) < tolerance) ?? false;
}

const IDENTITY_POSE: TransformState = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 };

/**
 * Re-expresses a layer's own transform (position, scale, rotation, opacity — keyframes
 * included) from the space of one parent into the space of another, so reparenting
 * leaves the layer exactly where it is on screen and keeps its animation.
 *
 * Like After Effects, both parents are frozen at their pose at the moment of parenting
 * (`fromParent` / `toParent`, world transforms; null means "no parent"). Every keyframe
 * is mapped through that same fixed change of basis, so the child's own motion is
 * preserved and from then on the child follows whatever the new parent does.
 */
export function rebaseLayerTransform(
  layer: Layer,
  fromParent: TransformState | null,
  toParent: TransformState | null
): Pick<Layer, 'x' | 'y' | 'scaleX' | 'scaleY' | 'rotation' | 'opacity' | 'keyframes'> {
  const a = fromParent ?? IDENTITY_POSE;
  const b = toParent ?? IDENTITY_POSE;
  const safe = (n: number) => (Math.abs(n) < 0.001 ? (n < 0 ? -0.001 : 0.001) : n);

  // local (in A) -> world -> local (in B)
  const mapPoint = (lx: number, ly: number) => {
    const ra = (a.rotation * Math.PI) / 180;
    const sx = lx * a.scaleX;
    const sy = ly * a.scaleY;
    const wx = a.x + (sx * Math.cos(ra) - sy * Math.sin(ra));
    const wy = a.y + (sx * Math.sin(ra) + sy * Math.cos(ra));
    const rb = (-b.rotation * Math.PI) / 180;
    const dx = wx - b.x;
    const dy = wy - b.y;
    return {
      x: (dx * Math.cos(rb) - dy * Math.sin(rb)) / safe(b.scaleX),
      y: (dx * Math.sin(rb) + dy * Math.cos(rb)) / safe(b.scaleY),
    };
  };
  const round = (n: number, p = 100) => Math.round(n * p) / p;
  const withEasing = <K extends { time: number; value: number }>(k: K, easing: Keyframe['easing']) =>
    easing ? { ...k, easing } : k;

  const kf = layer.keyframes || {};
  const keyframes = { ...kf };

  // Position. With no relative rotation each axis maps on its own, so keyframes stay as they
  // are. A relative rotation mixes x and y, so both axes get keys at the same times (the union
  // of their key times); an affine map of two curves that share times and easing is exact.
  const xs = kf.x ?? [];
  const ys = kf.y ?? [];
  const mixesAxes = Math.abs(Math.sin(((a.rotation - b.rotation) * Math.PI) / 180)) > 1e-6;
  if (mixesAxes && (xs.length || ys.length)) {
    const sameTiming =
      !xs.length ||
      !ys.length ||
      (xs.length === ys.length && xs.every((k, i) => k.time === ys[i].time && k.easing === ys[i].easing));
    let times: number[];
    let easingAt: (own: typeof xs, other: typeof xs, time: number) => Keyframe['easing'];
    if (sameTiming) {
      // One axis static, or both share times and easing: re-using those keys stays exact.
      times = [...new Set([...xs, ...ys].map((k) => k.time))].sort((p, q) => p - q);
      easingAt = (own, other, time) => (own.find((k) => k.time === time) ?? other.find((k) => k.time === time))?.easing;
    } else {
      // Differently timed axes can't share eased segments, so bake the motion at 10 keys/s.
      const first = Math.min(xs[0].time, ys[0].time);
      const last = Math.max(xs[xs.length - 1].time, ys[ys.length - 1].time);
      const steps = Math.max(1, Math.ceil((last - first) * 10));
      times = Array.from({ length: steps + 1 }, (_, i) => round(first + ((last - first) * i) / steps, 1000));
      easingAt = () => 'linear';
    }
    const pts = times.map((time) => mapPoint(getInterpolatedValue(layer, 'x', time), getInterpolatedValue(layer, 'y', time)));
    keyframes.x = times.map((time, i) => withEasing({ time, value: round(pts[i].x) }, easingAt(xs, ys, time)));
    keyframes.y = times.map((time, i) => withEasing({ time, value: round(pts[i].y) }, easingAt(ys, xs, time)));
  } else {
    if (xs.length) keyframes.x = xs.map((k) => ({ ...k, value: round(mapPoint(k.value, 0).x) }));
    if (ys.length) keyframes.y = ys.map((k) => ({ ...k, value: round(mapPoint(0, k.value).y) }));
  }
  const base = mapPoint(layer.x ?? 0, layer.y ?? 0);

  const scaleXF = a.scaleX / safe(b.scaleX);
  const scaleYF = a.scaleY / safe(b.scaleY);
  const rotD = a.rotation - b.rotation;
  const opF = b.opacity > 0 ? a.opacity / b.opacity : 1;
  const mapList = (prop: AnimatableProp, f: (v: number) => number) => {
    const list = kf[prop];
    if (list?.length) keyframes[prop] = list.map((k) => ({ ...k, value: f(k.value) }));
  };
  mapList('scaleX', (v) => round(v * scaleXF, 1000));
  mapList('scaleY', (v) => round(v * scaleYF, 1000));
  mapList('rotation', (v) => round(v + rotD));
  mapList('opacity', (v) => round(v * opF));

  return {
    x: round(base.x),
    y: round(base.y),
    scaleX: round((layer.scaleX ?? 1) * scaleXF, 1000),
    scaleY: round((layer.scaleY ?? 1) * scaleYF, 1000),
    rotation: round((layer.rotation ?? 0) + rotD),
    opacity: round((layer.opacity ?? 1) * opF),
    keyframes,
  };
}

/* ---------------- Loop behaviour timing ---------------- */

const SPEED_STEP = 1 / 120;
/** Running total of cycles for keyframed loop speed, cached per keyframe list (keyframe edits replace the array). */
const speedTables = new WeakMap<Keyframe[], { key: string; cum: Float64Array; tEnd: number }>();

/**
 * Loop cycles completed between the layer start and `t`. A constant speed is just elapsed × speed;
 * a keyframed speed is integrated, so slowing down or speeding up never makes the motion jump.
 */
export function loopCycles(layer: Layer, start: number, t: number): number {
  const lt = Math.max(0, t - start);
  const kfs = layer.keyframes?.loopSpeed;
  if (!kfs || kfs.length === 0) return lt * Math.max(0.05, layer.loopSpeed ?? 1);

  const speedAt = (tt: number) => Math.max(0, getInterpolatedValue(layer, 'loopSpeed', tt));
  const key = `${start}|${layer.easing}`;
  let table = speedTables.get(kfs);
  if (!table || table.key !== key) {
    // integrate up to the last keyframe; after it the speed is constant
    const tEnd = Math.max(start, kfs[kfs.length - 1].time);
    const n = Math.max(1, Math.ceil((tEnd - start) / SPEED_STEP));
    const cum = new Float64Array(n + 1);
    let prev = speedAt(start);
    for (let i = 1; i <= n; i++) {
      const cur = speedAt(start + i * SPEED_STEP);
      cum[i] = cum[i - 1] + ((prev + cur) / 2) * SPEED_STEP;
      prev = cur;
    }
    table = { key, cum, tEnd: start + n * SPEED_STEP };
    speedTables.set(kfs, table);
  }
  const { cum, tEnd } = table;
  const n = cum.length - 1;
  if (start + lt >= tEnd) return cum[n] + (start + lt - tEnd) * speedAt(tEnd);
  const pos = lt / SPEED_STEP;
  const i = Math.floor(pos);
  return cum[i] + (cum[i + 1] - cum[i]) * (pos - i);
}
