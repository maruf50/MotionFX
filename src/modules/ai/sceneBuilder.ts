/* ==========================================================================
   AI Scene Spec → MotionFX layers
   Builds the same Layer objects the editor and templates produce, on the
   800 × 450 design canvas (the context scales them to the active resolution).
   ========================================================================== */
import type { AnimatableProp, Layer } from '@/types/motion';
import { uid } from '@/modules/keyframes/evaluator';
import { MOTION_PRESETS, applyPresetToLayer } from '@/modules/presets/motionPresets';
import { createShapeLayer } from '@/modules/layers/defaults';
import { SHAPE_KINDS, ShapeKind } from './catalog';
import type { SceneSpec, SpecLayer } from './validate';

const ACCENTS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#f43f5e'];
const CX = 400;
const CY = 225;

interface Built {
  layer: Layer;
  children: Built[];
}

function baseText(spec: SpecLayer): Layer {
  const fontSize = (spec.props.fontSize as number | undefined) ?? 48;
  const lines = String(spec.props.text ?? 'Text').split('\n').length;
  return {
    id: uid('ai_text'),
    name: spec.name,
    type: 'text',
    visible: true,
    text: 'Text',
    fontSize,
    fontFamily: 'Inter',
    fontWeight: 700,
    fontStyle: 'normal',
    fill: '#ffffff',
    stroke: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    borderStyle: 'none',
    animateDash: false,
    textEffect: 'none',
    textProgress: 100,
    textSpeed: 1,
    textAlign: 'center',
    easing: 'easeOutCubic',
    width: 420,
    height: Math.round(fontSize * 1.3 * lines),
    keyframes: {},
  };
}

function baseGroup(spec: SpecLayer): Layer {
  return {
    id: uid('ai_group'),
    name: spec.name,
    type: 'group',
    isGroup: true,
    expanded: true,
    visible: true,
    fill: 'transparent',
    stroke: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    borderStyle: 'none',
    animateDash: false,
    easing: 'easeOutCubic',
    width: 800,
    height: 450,
    keyframes: {},
  };
}

function baseSound(spec: SpecLayer, duration: number): Layer {
  const effect = spec.props.soundEffect ?? 'whoosh';
  const start = spec.start ?? 0;
  return {
    id: uid('ai_sfx'),
    name: spec.name.startsWith('♪') ? spec.name : `♪ ${spec.name}`,
    type: 'audio',
    visible: true,
    soundEffect: effect,
    audioType: effect === 'ambientBed' ? 'music' : 'sfx',
    audioVolume: 80,
    audioPitch: 1,
    audioLoop: false,
    audioMuted: false,
    startTime: start,
    endTime: spec.end ?? Math.min(duration, start + (effect === 'ambientBed' ? duration : 1)),
    easing: 'linear',
    fill: '#ec4899',
    stroke: '#f472b6',
    borderWidth: 0,
    borderRadius: 0,
    borderStyle: 'none',
    animateDash: false,
    width: 0,
    height: 0,
    keyframes: {},
  };
}

const isShape = (k: string): k is ShapeKind => (SHAPE_KINDS as readonly string[]).includes(k);

function buildOne(spec: SpecLayer, duration: number, counter: { n: number }): Built {
  const index = counter.n++;
  if (spec.kind === 'sound') {
    return { layer: { ...baseSound(spec, duration), ...spec.props, keyframes: {} }, children: [] };
  }

  const x = spec.keyframes.x?.[0]?.value ?? spec.x ?? CX;
  const y = spec.keyframes.y?.[0]?.value ?? spec.y ?? CY;

  let layer: Layer =
    spec.kind === 'text'
      ? baseText(spec)
      : spec.kind === 'group'
        ? baseGroup(spec)
        : isShape(spec.kind)
          ? createShapeLayer(spec.kind, { index, color: ACCENTS[index % ACCENTS.length], x, y })
          : baseGroup(spec);

  const start = spec.start;
  const end = spec.end;
  const layerStart = start ?? 0;

  // Built-in progress tracks from the shape defaults start at t=0; shift them to when the layer appears.
  const defaults = { ...layer.keyframes };
  if (layerStart > 0) {
    (Object.keys(defaults) as AnimatableProp[]).forEach((p) => {
      defaults[p] = defaults[p]?.map((k) => ({ ...k, time: Math.min(duration, k.time + layerStart) }));
    });
  }

  layer = {
    ...layer,
    ...spec.props,
    name: spec.name,
    x,
    y,
    width: spec.width ?? layer.width,
    height: spec.height ?? layer.height,
    rotation: spec.rotation ?? 0,
    opacity: spec.opacity ?? 1,
    scaleX: spec.scaleX ?? 1,
    scaleY: spec.scaleY ?? 1,
    keyframes: {
      ...defaults,
      ...spec.keyframes,
    },
  };
  if (start !== undefined || end !== undefined) {
    layer.startTime = layerStart;
    layer.endTime = end ?? duration;
  }
  // Positions live in single keyframes (as in templates) so groups and presets can re-time them.
  if (!layer.keyframes.x?.length) layer.keyframes.x = [{ time: 0, value: x }];
  if (!layer.keyframes.y?.length) layer.keyframes.y = [{ time: 0, value: y }];

  // Text effects play via textProgress; give them a sensible default window.
  if (layer.type === 'text' && layer.textEffect && layer.textEffect !== 'none' && !spec.keyframes.textProgress?.length) {
    const t1 = Math.min(end ?? duration, layerStart + 1.6);
    layer.keyframes.textProgress = [
      { time: layerStart, value: 0 },
      { time: t1, value: 100, easing: 'easeOutCubic' },
    ];
  }

  if (spec.filters.length) layer.filters = spec.filters;

  spec.animate.forEach((a) => {
    const preset = MOTION_PRESETS.find((p) => p.id === a.id);
    if (preset) {
      layer = applyPresetToLayer(layer, preset, { start: a.start, duration: a.duration ?? preset.defaultDuration, compDuration: duration });
    }
  });

  const children = spec.kind === 'group' ? spec.children.map((c) => localize(buildOne(c, duration, counter), x, y)) : [];
  return { layer, children };
}

/** Moves a built item from canvas coordinates into its parent's local space. */
function localize(item: Built, ox: number, oy: number): Built {
  const l = item.layer;
  if (l.type === 'audio') return item;
  return {
    ...item,
    layer: {
      ...l,
      x: (l.x ?? 0) - ox,
      y: (l.y ?? 0) - oy,
      keyframes: {
        ...l.keyframes,
        x: (l.keyframes.x || []).map((k) => ({ ...k, value: k.value - ox })),
        y: (l.keyframes.y || []).map((k) => ({ ...k, value: k.value - oy })),
      },
    },
  };
}

/** Flattens back-to-front items into the editor's front-first stack (groups sit right above their children). */
function stack(items: Built[]): Layer[] {
  const out: Layer[] = [];
  const walk = (list: Built[], parent?: Layer) => {
    [...list].reverse().forEach((it) => {
      const placed: Layer = parent
        ? {
            ...it.layer,
            parentId: parent.id,
            groupId: parent.id,
            startTime: it.layer.startTime ?? parent.startTime,
            endTime: it.layer.endTime ?? parent.endTime,
          }
        : it.layer;
      out.push(placed);
      if (it.children.length) walk(it.children, placed);
    });
  };
  walk(items);
  return out;
}

export interface BuiltScene {
  name: string;
  duration: number;
  canvasBg: string;
  /** front-first, 800 × 450 design coordinates */
  layers: Layer[];
  fonts: string[];
}

export function buildScene(scene: SceneSpec): BuiltScene {
  const counter = { n: 0 };
  const layers = stack(scene.layers.map((l) => buildOne(l, scene.duration, counter)));
  const fonts = new Set<string>();
  layers.forEach((l) => {
    if (l.fontFamily) fonts.add(l.fontFamily);
    if (l.btnFontFamily) fonts.add(l.btnFontFamily);
  });
  return { name: scene.name, duration: scene.duration, canvasBg: scene.background, layers, fonts: [...fonts] };
}
