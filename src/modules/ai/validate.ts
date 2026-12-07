/* ==========================================================================
   AI Scene Spec — parse, validate and normalise model output.
   Anything unknown is dropped (with a warning), numbers are clamped, and
   only fatal problems (unparseable JSON, no usable layers) trigger a repair
   round-trip with the model.
   ========================================================================== */
import type { AnimatableProp, CardItem, EasingType, GraphDataItem, Keyframe, Layer, LayerFilterItem, LayerFilterType, PathPoint } from '@/types/motion';
import {
  EASINGS,
  FIELD_INDEX,
  FILTER_PARAMS,
  FILTER_TYPES,
  FieldSpec,
  KEYFRAME_PROPS,
  LAYER_KINDS,
  LayerKind,
  PRESET_IDS,
} from './catalog';

export const MAX_LAYERS = 60;

export interface SpecLayer {
  kind: LayerKind;
  name: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
  scaleX?: number;
  scaleY?: number;
  start?: number;
  end?: number;
  props: Partial<Layer>;
  animate: { id: string; start: number; duration?: number }[];
  keyframes: Partial<Record<AnimatableProp, Keyframe[]>>;
  filters: LayerFilterItem[];
  children: SpecLayer[];
}

export interface SceneSpec {
  name: string;
  duration: number;
  background: string;
  layers: SpecLayer[];
}

export type ValidationResult =
  | { ok: true; scene: SceneSpec; warnings: string[] }
  | { ok: false; errors: string[] };

/* ---------------- primitives ---------------- */

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([^)]{3,60}\)|hsla?\([^)]{3,60}\)|transparent)$/i;
export const isColor = (v: unknown): v is string => typeof v === 'string' && COLOR_RE.test(v.trim());

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Pulls the JSON object out of a model reply (tolerates code fences and stray prose). */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) return JSON.parse(cleaned.slice(first, last + 1));
    throw new Error('no JSON object found');
  }
}

function checkField(spec: FieldSpec, raw: unknown): { ok: true; value: unknown } | { ok: false } {
  switch (spec.t) {
    case 'num': {
      const n = num(raw);
      if (n === undefined) return { ok: false };
      const v = clamp(n, spec.min, spec.max);
      return { ok: true, value: spec.int ? Math.round(v) : v };
    }
    case 'enum': {
      if (typeof raw !== 'string') return { ok: false };
      const hit = spec.values.find((x) => x.toLowerCase() === raw.toLowerCase());
      return hit ? { ok: true, value: hit } : { ok: false };
    }
    case 'str':
      return typeof raw === 'string' || typeof raw === 'number'
        ? { ok: true, value: String(raw).slice(0, spec.max ?? 200) }
        : { ok: false };
    case 'color':
      return isColor(raw) ? { ok: true, value: raw.trim() } : { ok: false };
    case 'bool':
      return typeof raw === 'boolean' ? { ok: true, value: raw } : raw === 'true' || raw === 'false' ? { ok: true, value: raw === 'true' } : { ok: false };
    case 'colors': {
      if (!Array.isArray(raw)) return { ok: false };
      const list = raw.filter(isColor).slice(0, 12);
      return list.length ? { ok: true, value: list } : { ok: false };
    }
    case 'json':
      return { ok: true, value: raw }; // handled by sanitizeJsonField
  }
}

/* ---------------- structured fields ---------------- */

function sanitizeJsonField(key: string, raw: unknown): unknown | undefined {
  if (!Array.isArray(raw)) return undefined;
  if (key === 'pathPoints') {
    const pts: PathPoint[] = [];
    raw.slice(0, 40).forEach((p) => {
      if (!isObj(p)) return;
      const x = num(p.x);
      const y = num(p.y);
      if (x === undefined || y === undefined) return;
      const pt: PathPoint = { x: clamp(x, -2000, 2000), y: clamp(y, -2000, 2000) };
      (['cp1x', 'cp1y', 'cp2x', 'cp2y'] as const).forEach((k) => {
        const v = num(p[k]);
        if (v !== undefined) pt[k] = clamp(v, -2000, 2000);
      });
      pts.push(pt);
    });
    return pts.length >= 2 ? pts : undefined;
  }
  if (key === 'graphData') {
    const items: GraphDataItem[] = [];
    raw.slice(0, 24).forEach((d, idx) => {
      if (!isObj(d)) return;
      const value = num(d.value);
      if (value === undefined) return;
      const item: GraphDataItem = { id: String(idx + 1), label: String(d.label ?? `#${idx + 1}`).slice(0, 24), value };
      if (isColor(d.color)) item.color = d.color;
      const sec = num(d.secondaryValue);
      if (sec !== undefined) item.secondaryValue = sec;
      items.push(item);
    });
    return items.length ? items : undefined;
  }
  if (key === 'cardItems') {
    const items: CardItem[] = [];
    raw.slice(0, 30).forEach((d, idx) => {
      if (!isObj(d)) return;
      const item: CardItem = { id: `ai_card_${idx}` };
      (['title', 'subtitle', 'badge'] as const).forEach((k) => {
        if (typeof d[k] === 'string') item[k] = (d[k] as string).slice(0, 80);
      });
      (['color', 'gradientEnd', 'textColor', 'borderColor'] as const).forEach((k) => {
        if (isColor(d[k])) item[k] = d[k] as string;
      });
      items.push(item);
    });
    return items.length ? items : undefined;
  }
  return undefined;
}

function sanitizeKeyframes(raw: unknown, duration: number, warn: (m: string) => void, where: string) {
  const out: Partial<Record<AnimatableProp, Keyframe[]>> = {};
  if (!isObj(raw)) return out;
  Object.entries(raw).forEach(([prop, track]) => {
    const dom = KEYFRAME_PROPS[prop as AnimatableProp];
    if (!dom) return warn(`${where}: unknown keyframe prop "${prop}" ignored`);
    if (!Array.isArray(track)) return;
    const keys: Keyframe[] = [];
    track.forEach((k) => {
      // accept [t, v, easing?] or {time, value, easing?}
      const t = num(Array.isArray(k) ? k[0] : isObj(k) ? k.time : undefined);
      const v = num(Array.isArray(k) ? k[1] : isObj(k) ? k.value : undefined);
      const ez = Array.isArray(k) ? k[2] : isObj(k) ? k.easing : undefined;
      if (t === undefined || v === undefined) return;
      const kf: Keyframe = { time: clamp(t, 0, duration), value: clamp(v, dom.min, dom.max) };
      if (typeof ez === 'string' && (EASINGS as readonly string[]).includes(ez)) kf.easing = ez as EasingType;
      keys.push(kf);
    });
    keys.sort((a, b) => a.time - b.time);
    // drop duplicate times (keep the last)
    const dedup = keys.filter((k, idx) => idx === keys.length - 1 || keys[idx + 1].time !== k.time);
    if (dedup.length) out[prop as AnimatableProp] = dedup;
  });
  return out;
}

let filterSeq = 0;
function sanitizeFilters(raw: unknown, warn: (m: string) => void, where: string): LayerFilterItem[] {
  if (!Array.isArray(raw)) return [];
  const out: LayerFilterItem[] = [];
  raw.slice(0, 6).forEach((f) => {
    if (!isObj(f) || typeof f.type !== 'string' || !(FILTER_TYPES as readonly string[]).includes(f.type)) {
      return warn(`${where}: unknown filter ${isObj(f) ? JSON.stringify(f.type) : ''} ignored`);
    }
    const item: LayerFilterItem = { id: `aifx_${Date.now().toString(36)}_${++filterSeq}`, type: f.type as LayerFilterType, enabled: true, intensity: 100 };
    Object.entries(f).forEach(([k, v]) => {
      if (k === 'type') return;
      const spec = FILTER_PARAMS[k];
      if (!spec) return;
      const res = checkField(spec, v);
      if (res.ok) (item as unknown as Record<string, unknown>)[k] = res.value;
    });
    out.push(item);
  });
  return out;
}

/* ---------------- layers ---------------- */

const KIND_ALIASES: Record<string, LayerKind> = {
  square: 'rect', rectangle: 'rect', box: 'rect', ellipse: 'circle', dot: 'circle', hexagon: 'polygon', triangle: 'polygon',
  chart: 'graph', audio: 'sound', sfx: 'sound', progress: 'bar', progressbar: 'bar', grid: 'array', matrix: 'array',
  cards: 'card', path: 'pathDraw', confetti: 'particles', countdown: 'timer', stopwatch: 'timer', clock: 'timer', label: 'text', heading: 'text', title: 'text',
};

const BASE_KEYS = new Set([
  'kind', 'type', 'name', 'x', 'y', 'width', 'height', 'rotation', 'opacity', 'scale', 'scaleX', 'scaleY',
  'start', 'end', 'animate', 'keyframes', 'filters', 'children',
]);

function sanitizeLayer(
  raw: unknown,
  duration: number,
  warn: (m: string) => void,
  budget: { left: number },
  path: string
): SpecLayer | null {
  if (!isObj(raw)) return null;
  if (budget.left <= 0) {
    warn(`layer limit (${MAX_LAYERS}) reached; extra layers dropped`);
    return null;
  }
  const rawKind = String(raw.kind ?? raw.type ?? '').trim();
  const kind: LayerKind | undefined =
    (LAYER_KINDS as readonly string[]).find((k) => k.toLowerCase() === rawKind.toLowerCase()) as LayerKind | undefined ??
    KIND_ALIASES[rawKind.toLowerCase()];
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : `${kind ?? rawKind} layer`;
  const where = `${path}"${name}"`;
  if (!kind) {
    warn(`${where}: unsupported kind "${rawKind}" dropped`);
    return null;
  }
  if (kind === 'sound' && !raw.soundEffect) {
    warn(`${where}: sound without soundEffect dropped`);
    return null;
  }
  budget.left -= 1;

  const layer: SpecLayer = { kind, name, props: {}, animate: [], keyframes: {}, filters: [], children: [] };

  const geo = (k: 'x' | 'y' | 'width' | 'height' | 'rotation', min: number, max: number) => {
    const v = num(raw[k]);
    if (v !== undefined) layer[k] = clamp(v, min, max);
  };
  geo('x', -1600, 2400);
  geo('y', -900, 1350);
  geo('width', 1, 3000);
  geo('height', 1, 3000);
  geo('rotation', -3600, 3600);
  const op = num(raw.opacity);
  if (op !== undefined) layer.opacity = clamp(op > 1 ? op / 100 : op, 0, 1);
  const sc = num(raw.scale);
  if (sc !== undefined) layer.scaleX = layer.scaleY = clamp(sc, -10, 10);
  const sx = num(raw.scaleX);
  const sy = num(raw.scaleY);
  if (sx !== undefined) layer.scaleX = clamp(sx, -10, 10);
  if (sy !== undefined) layer.scaleY = clamp(sy, -10, 10);

  const st = num(raw.start);
  const en = num(raw.end);
  if (st !== undefined) layer.start = clamp(st, 0, Math.max(0, duration - 0.1));
  if (en !== undefined) layer.end = clamp(en, (layer.start ?? 0) + 0.1, duration);

  // kind-specific fields
  Object.entries(raw).forEach(([key, value]) => {
    if (BASE_KEYS.has(key) || value === null || value === undefined) return;
    const entries = FIELD_INDEX.get(key);
    const entry = entries?.find((en) => en.kinds === '*' ? kind !== 'sound' : en.kinds.includes(kind));
    if (!entry) {
      warn(`${where}: field "${key}" is not available on ${kind} — ignored`);
      return;
    }
    const res = checkField(entry.spec, value);
    if (!res.ok) {
      warn(`${where}: invalid ${key}=${JSON.stringify(value).slice(0, 40)} ignored`);
      return;
    }
    const v = entry.spec.t === 'json' ? sanitizeJsonField(key, res.value) : res.value;
    if (v === undefined) {
      warn(`${where}: invalid ${key} ignored`);
      return;
    }
    (layer.props as Record<string, unknown>)[key] = v;
  });

  if (Array.isArray(raw.animate)) {
    raw.animate.slice(0, 8).forEach((a) => {
      const id = Array.isArray(a) ? a[0] : isObj(a) ? (a.id ?? a.preset) : undefined;
      const s = num(Array.isArray(a) ? a[1] : isObj(a) ? a.start : undefined);
      const d = num(Array.isArray(a) ? a[2] : isObj(a) ? a.duration : undefined);
      if (typeof id !== 'string' || !PRESET_IDS.includes(id)) return warn(`${where}: unknown preset ${JSON.stringify(id)} ignored`);
      layer.animate.push({ id, start: clamp(s ?? layer.start ?? 0, 0, duration), duration: d !== undefined ? clamp(d, 0.1, duration) : undefined });
    });
  }

  if (kind !== 'sound') {
    layer.keyframes = sanitizeKeyframes(raw.keyframes, duration, warn, where);
    layer.filters = sanitizeFilters(raw.filters, warn, where);
  }

  if (kind === 'group') {
    const kids = Array.isArray(raw.children) ? raw.children : [];
    layer.children = kids
      .map((c) => sanitizeLayer(c, duration, warn, budget, `${name} › `))
      .filter((c): c is SpecLayer => !!c);
    if (!layer.children.length) {
      warn(`${where}: empty group dropped`);
      budget.left += 1;
      return null;
    }
  }
  return layer;
}

export function validateScene(raw: unknown): ValidationResult {
  if (!isObj(raw)) return { ok: false, errors: ['The reply must be a single JSON object.'] };
  const warnings: string[] = [];
  const warn = (m: string) => {
    if (warnings.length < 80) warnings.push(m);
  };

  const duration = clamp(num(raw.duration) ?? 6, 2, 30);
  const background = isColor(raw.background) ? raw.background.trim() : isColor(raw.canvasBg) ? (raw.canvasBg as string).trim() : '#0b0b12';
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'AI Scene';

  if (!Array.isArray(raw.layers) || raw.layers.length === 0) {
    return { ok: false, errors: ['"layers" must be a non-empty array of layer objects.'] };
  }
  const budget = { left: MAX_LAYERS };
  const layers = raw.layers.map((l) => sanitizeLayer(l, duration, warn, budget, '')).filter((l): l is SpecLayer => !!l);
  const visual = (list: SpecLayer[]): boolean => list.some((l) => l.kind !== 'sound' && (l.kind !== 'group' || visual(l.children)));
  if (!visual(layers)) {
    return { ok: false, errors: ['No usable visual layers were found.', ...warnings.slice(0, 10)] };
  }
  return { ok: true, scene: { name, duration, background, layers }, warnings };
}
