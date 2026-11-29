import { AnimatableProp, EasingType, Keyframe, Layer } from '@/types/motion';
import { getInterpolatedValue } from '../keyframes/evaluator';

export type PresetCategory = 'in' | 'emphasis' | 'out';

interface PresetKey {
  /** 0..1 position within the preset duration */
  at: number;
  /** Value builder from the layer's resting value at the anchor time */
  v: (base: number) => number;
  /** Easing for the segment that starts at this key */
  ease?: EasingType;
}

export interface MotionPreset {
  id: string;
  label: string;
  category: PresetCategory;
  emoji: string;
  defaultDuration: number;
  tracks: Partial<Record<AnimatableProp, PresetKey[]>>;
}

const same = (b: number) => b;
const k = (at: number, v: (b: number) => number, ease?: EasingType): PresetKey => ({ at, v, ease });

/** Rest-state helpers: scale and opacity "resting" values come from the layer itself */
export const MOTION_PRESETS: MotionPreset[] = [
  // ------------------------------------------------------------------ IN
  { id: 'fadeIn', label: 'Fade In', category: 'in', emoji: '🌫️', defaultDuration: 0.6,
    tracks: { opacity: [k(0, () => 0, 'easeOutCubic'), k(1, same)] } },
  { id: 'popIn', label: 'Pop In', category: 'in', emoji: '💥', defaultDuration: 0.6,
    tracks: {
      scaleX: [k(0, () => 0, 'backOut'), k(1, same)],
      scaleY: [k(0, () => 0, 'backOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.4, same)],
    } },
  { id: 'slideUpIn', label: 'Rise Up', category: 'in', emoji: '⬆️', defaultDuration: 0.7,
    tracks: {
      y: [k(0, (b) => b + 90, 'expoOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.6, same)],
    } },
  { id: 'slideDownIn', label: 'Drop Down', category: 'in', emoji: '⬇️', defaultDuration: 0.7,
    tracks: {
      y: [k(0, (b) => b - 90, 'expoOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.6, same)],
    } },
  { id: 'slideFromLeft', label: 'From Left', category: 'in', emoji: '➡️', defaultDuration: 0.7,
    tracks: {
      x: [k(0, (b) => b - 220, 'expoOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.5, same)],
    } },
  { id: 'slideFromRight', label: 'From Right', category: 'in', emoji: '⬅️', defaultDuration: 0.7,
    tracks: {
      x: [k(0, (b) => b + 220, 'expoOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.5, same)],
    } },
  { id: 'bounceIn', label: 'Bounce In', category: 'in', emoji: '🏀', defaultDuration: 1.0,
    tracks: {
      y: [k(0, (b) => b - 260, 'bounce'), k(1, same)],
      opacity: [k(0, () => 0, 'linear'), k(0.15, same)],
    } },
  { id: 'zoomIn', label: 'Zoom In', category: 'in', emoji: '🔍', defaultDuration: 0.7,
    tracks: {
      scaleX: [k(0, (b) => b * 2.6, 'expoOut'), k(1, same)],
      scaleY: [k(0, (b) => b * 2.6, 'expoOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.6, same)],
    } },
  { id: 'spinIn', label: 'Spin In', category: 'in', emoji: '🌀', defaultDuration: 0.8,
    tracks: {
      rotation: [k(0, (b) => b - 200, 'expoOut'), k(1, same)],
      scaleX: [k(0, () => 0, 'backOut'), k(1, same)],
      scaleY: [k(0, () => 0, 'backOut'), k(1, same)],
    } },
  { id: 'elasticIn', label: 'Elastic', category: 'in', emoji: '🪀', defaultDuration: 1.1,
    tracks: {
      scaleX: [k(0, () => 0, 'elastic'), k(1, same)],
      scaleY: [k(0, () => 0, 'elastic'), k(1, same)],
    } },
  { id: 'flipIn', label: 'Flip In', category: 'in', emoji: '🃏', defaultDuration: 0.7,
    tracks: {
      scaleX: [k(0, () => 0, 'backOut'), k(1, same)],
      opacity: [k(0, () => 0, 'linear'), k(0.3, same)],
    } },
  { id: 'stretchIn', label: 'Stretch', category: 'in', emoji: '↔️', defaultDuration: 0.8,
    tracks: {
      scaleX: [k(0, (b) => b * 2.2, 'expoOut'), k(1, same)],
      scaleY: [k(0, () => 0.05, 'expoOut'), k(1, same)],
      opacity: [k(0, () => 0, 'easeOutCubic'), k(0.4, same)],
    } },

  // ------------------------------------------------------------ EMPHASIS
  { id: 'pulse', label: 'Pulse', category: 'emphasis', emoji: '💗', defaultDuration: 0.6,
    tracks: {
      scaleX: [k(0, same, 'easeInOutSine'), k(0.5, (b) => b * 1.15, 'easeInOutSine'), k(1, same)],
      scaleY: [k(0, same, 'easeInOutSine'), k(0.5, (b) => b * 1.15, 'easeInOutSine'), k(1, same)],
    } },
  { id: 'shake', label: 'Shake', category: 'emphasis', emoji: '🫨', defaultDuration: 0.6,
    tracks: {
      x: [
        k(0, same, 'easeInOutSine'), k(0.15, (b) => b - 14, 'easeInOutSine'), k(0.3, (b) => b + 12, 'easeInOutSine'),
        k(0.45, (b) => b - 9, 'easeInOutSine'), k(0.6, (b) => b + 6, 'easeInOutSine'), k(0.8, (b) => b - 3, 'easeInOutSine'), k(1, same),
      ],
    } },
  { id: 'wobble', label: 'Wobble', category: 'emphasis', emoji: '🔔', defaultDuration: 0.8,
    tracks: {
      rotation: [
        k(0, same, 'easeInOutSine'), k(0.2, (b) => b - 12, 'easeInOutSine'), k(0.4, (b) => b + 10, 'easeInOutSine'),
        k(0.6, (b) => b - 6, 'easeInOutSine'), k(0.8, (b) => b + 3, 'easeInOutSine'), k(1, same),
      ],
    } },
  { id: 'jump', label: 'Jump', category: 'emphasis', emoji: '🦘', defaultDuration: 0.7,
    tracks: {
      y: [k(0, same, 'easeOutCubic'), k(0.4, (b) => b - 50, 'bounce'), k(1, same)],
      scaleY: [k(0, (b) => b * 0.85, 'backOut'), k(0.25, same, 'linear'), k(1, same)],
    } },
  { id: 'rubberBand', label: 'Rubber', category: 'emphasis', emoji: '🎈', defaultDuration: 0.8,
    tracks: {
      scaleX: [k(0, same, 'easeInOutSine'), k(0.3, (b) => b * 1.25, 'easeInOutSine'), k(0.45, (b) => b * 0.8, 'easeInOutSine'), k(0.65, (b) => b * 1.1, 'easeInOutSine'), k(1, same)],
      scaleY: [k(0, same, 'easeInOutSine'), k(0.3, (b) => b * 0.78, 'easeInOutSine'), k(0.45, (b) => b * 1.2, 'easeInOutSine'), k(0.65, (b) => b * 0.92, 'easeInOutSine'), k(1, same)],
    } },
  { id: 'tada', label: 'Tada', category: 'emphasis', emoji: '🎉', defaultDuration: 0.9,
    tracks: {
      scaleX: [k(0, same, 'easeInOutSine'), k(0.15, (b) => b * 0.9, 'easeInOutSine'), k(0.35, (b) => b * 1.12, 'easeInOutSine'), k(0.85, (b) => b * 1.12, 'easeInOutSine'), k(1, same)],
      scaleY: [k(0, same, 'easeInOutSine'), k(0.15, (b) => b * 0.9, 'easeInOutSine'), k(0.35, (b) => b * 1.12, 'easeInOutSine'), k(0.85, (b) => b * 1.12, 'easeInOutSine'), k(1, same)],
      rotation: [k(0, same, 'linear'), k(0.3, (b) => b - 4, 'linear'), k(0.45, (b) => b + 4, 'linear'), k(0.6, (b) => b - 4, 'linear'), k(0.75, (b) => b + 4, 'linear'), k(1, same)],
    } },
  { id: 'flash', label: 'Flash', category: 'emphasis', emoji: '⚡', defaultDuration: 0.8,
    tracks: {
      opacity: [k(0, same, 'linear'), k(0.25, () => 0, 'linear'), k(0.5, same, 'linear'), k(0.75, () => 0, 'linear'), k(1, same)],
    } },
  { id: 'spin360', label: 'Spin 360°', category: 'emphasis', emoji: '🔄', defaultDuration: 0.9,
    tracks: { rotation: [k(0, same, 'easeInOutCubic'), k(1, (b) => b + 360)] } },

  // ----------------------------------------------------------------- OUT
  { id: 'fadeOut', label: 'Fade Out', category: 'out', emoji: '🌫️', defaultDuration: 0.6,
    tracks: { opacity: [k(0, same, 'easeInOutCubic'), k(1, () => 0)] } },
  { id: 'popOut', label: 'Pop Out', category: 'out', emoji: '🫧', defaultDuration: 0.5,
    tracks: {
      scaleX: [k(0, same, 'anticipate'), k(1, () => 0)],
      scaleY: [k(0, same, 'anticipate'), k(1, () => 0)],
    } },
  { id: 'sinkOut', label: 'Sink Down', category: 'out', emoji: '⬇️', defaultDuration: 0.6,
    tracks: {
      y: [k(0, same, 'easeInCubic'), k(1, (b) => b + 90)],
      opacity: [k(0, same, 'easeInCubic'), k(1, () => 0)],
    } },
  { id: 'floatOut', label: 'Float Up', category: 'out', emoji: '🎈', defaultDuration: 0.6,
    tracks: {
      y: [k(0, same, 'easeInCubic'), k(1, (b) => b - 90)],
      opacity: [k(0, same, 'easeInCubic'), k(1, () => 0)],
    } },
  { id: 'exitLeft', label: 'Exit Left', category: 'out', emoji: '⬅️', defaultDuration: 0.6,
    tracks: {
      x: [k(0, same, 'anticipate'), k(1, (b) => b - 260)],
      opacity: [k(0, same, 'easeInCubic'), k(1, () => 0)],
    } },
  { id: 'exitRight', label: 'Exit Right', category: 'out', emoji: '➡️', defaultDuration: 0.6,
    tracks: {
      x: [k(0, same, 'anticipate'), k(1, (b) => b + 260)],
      opacity: [k(0, same, 'easeInCubic'), k(1, () => 0)],
    } },
  { id: 'zoomOut', label: 'Zoom Out', category: 'out', emoji: '🔭', defaultDuration: 0.6,
    tracks: {
      scaleX: [k(0, same, 'easeInCubic'), k(1, (b) => b * 2.4)],
      scaleY: [k(0, same, 'easeInCubic'), k(1, (b) => b * 2.4)],
      opacity: [k(0, same, 'easeInCubic'), k(1, () => 0)],
    } },
  { id: 'spinOut', label: 'Spin Out', category: 'out', emoji: '🌪️', defaultDuration: 0.7,
    tracks: {
      rotation: [k(0, same, 'easeInCubic'), k(1, (b) => b + 220)],
      scaleX: [k(0, same, 'anticipate'), k(1, () => 0)],
      scaleY: [k(0, same, 'anticipate'), k(1, () => 0)],
    } },
];

export interface ApplyPresetOptions {
  /** Absolute start time in seconds */
  start: number;
  duration: number;
  compDuration: number;
}

/**
 * Writes a preset's keyframes into a layer, anchored on the layer's resting values at `start`
 * (for "out" presets) or at the end of the preset window (for "in" presets, so they land on the
 * layer's current pose). Existing keyframes inside the window are replaced.
 */
export function applyPresetToLayer(layer: Layer, preset: MotionPreset, opts: ApplyPresetOptions): Layer {
  const dur = Math.max(0.1, opts.duration);
  const start = Math.max(0, Math.min(opts.compDuration - 0.05, opts.start));
  const end = Math.min(opts.compDuration, start + dur);
  const span = Math.max(0.05, end - start);
  const anchorT = preset.category === 'in' ? end : start;

  const keyframes = { ...(layer.keyframes || {}) };
  const baseUpdates: Partial<Layer> = {};

  (Object.keys(preset.tracks) as AnimatableProp[]).forEach((prop) => {
    const keys = preset.tracks[prop]!;
    const base = getInterpolatedValue(layer, prop, anchorT);
    const existing = (keyframes[prop] || []).filter(
      (kf) => kf.time < start - 0.03 || kf.time > end + 0.03
    );
    // If the track had no keyframes, keep the resting value outside the preset window
    if ((keyframes[prop]?.length ?? 0) === 0) {
      (baseUpdates as Record<string, number>)[prop] = base;
    }
    const added: Keyframe[] = keys.map((pk) => ({
      time: Math.round((start + pk.at * span) * 100) / 100,
      value: Math.round(pk.v(base) * 1000) / 1000,
      ...(pk.ease ? { easing: pk.ease } : {}),
    }));
    const merged = [...existing, ...added].sort((a, b) => a.time - b.time);
    // De-duplicate identical times (keep the preset key)
    const dedup: Keyframe[] = [];
    merged.forEach((kf) => {
      const last = dedup[dedup.length - 1];
      if (last && Math.abs(last.time - kf.time) < 0.005) dedup[dedup.length - 1] = kf;
      else dedup.push(kf);
    });
    keyframes[prop] = dedup;
  });

  return { ...layer, ...baseUpdates, keyframes };
}
