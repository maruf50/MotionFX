import {
  EASINGS,
  FIELD_GROUPS,
  FILTER_PARAMS,
  FILTER_TYPES,
  FieldSpec,
  KEYFRAME_PROPS,
  LAYER_KINDS,
  FONT_NAMES,
} from './catalog';
import { MOTION_PRESETS } from '@/modules/presets/motionPresets';

const describe = (spec: FieldSpec): string => {
  switch (spec.t) {
    case 'num':
      return `${spec.int ? 'int' : 'number'} ${spec.min}..${spec.max}${spec.note ? ` (${spec.note})` : ''}`;
    case 'enum':
      return `${spec.values.length > 30 ? 'one of the font names listed above' : spec.values.join('|')}${spec.note ? ` (${spec.note})` : ''}`;
    case 'str':
      return `string${spec.note ? ` (${spec.note})` : ''}`;
    case 'color':
      return `colour "#rrggbb" or rgba()${spec.note ? ` (${spec.note})` : ''}`;
    case 'bool':
      return `boolean${spec.note ? ` (${spec.note})` : ''}`;
    case 'colors':
      return `string[] of colours${spec.note ? ` (${spec.note})` : ''}`;
    case 'json':
      return spec.note;
  }
};

const fieldsText = FIELD_GROUPS.map(
  (g) => `### ${g.title}\n${Object.entries(g.fields).map(([k, v]) => `- ${k}: ${describe(v)}`).join('\n')}`
).join('\n\n');

const presetsText = MOTION_PRESETS.map((p) => `${p.id} (${p.category}, ${p.defaultDuration}s)`).join(', ');

const EXAMPLE = {
  name: 'Launch Teaser',
  duration: 5,
  background: '#0b0b12',
  layers: [
    {
      kind: 'particles', name: 'Starfield', x: 400, y: 225, width: 800, height: 450,
      particleMode: 'starfield', particleCount: 120, particleColors: ['#ffffff', '#a5b4fc'], opacity: 0.6,
    },
    {
      kind: 'group', name: 'Headline', start: 0, end: 5,
      animate: [['fadeIn', 0.2], ['zoomOut', 4.4, 0.5]],
      children: [
        { kind: 'rect', name: 'Glow Panel', x: 400, y: 210, width: 460, height: 150, fill: '#151528', stroke: '#6366f1', borderWidth: 1, borderRadius: 24, filters: [{ type: 'glow', glowColor: '#6366f1', glowRadius: 30 }] },
        { kind: 'text', name: 'Title', x: 400, y: 195, width: 440, height: 70, text: 'NOVA 2.0', fontFamily: 'Montserrat', fontWeight: 800, fontSize: 64, fill: '#ffffff', textEffect: 'tracking', keyframes: { textProgress: [[0.3, 0], [1.4, 100, 'expoOut']] } },
        { kind: 'text', name: 'Tagline', x: 400, y: 250, width: 420, height: 30, text: 'Faster. Lighter. Yours.', fontSize: 20, fontWeight: 500, fill: '#a5b4fc', animate: [['slideUpIn', 1.0]] },
      ],
    },
    {
      kind: 'button', name: 'CTA', x: 400, y: 360, width: 220, height: 56, start: 1.8, btnText: 'Join the beta', btnStyle: 'gradient', btnColor: '#6366f1', btnGradientEnd: '#ec4899', btnAnimation: 'pulseGlow',
      animate: [['popIn', 1.8]], loopBehavior: 'breathe', loopSpeed: 0.8, loopAmount: 40,
    },
    { kind: 'sound', name: 'Whoosh', soundEffect: 'whoosh', start: 0.2, end: 1.2, audioVolume: 70 },
    { kind: 'sound', name: 'Pop', soundEffect: 'pop', start: 1.8, end: 2.3, audioVolume: 80 },
  ],
};

export const SYSTEM_PROMPT = `You are the motion designer inside MotionFX, a browser-based motion graphics editor.
You turn a user's prompt into a complete, polished animated scene, expressed ONLY as a JSON "Scene Spec" that MotionFX builds into real, editable timeline layers.

# Output
Reply with exactly one JSON object and nothing else (no prose, no markdown fences):
{
  "name": string,                  // short composition name
  "duration": number,              // seconds, 2..30
  "background": "#rrggbb",         // canvas background colour
  "layers": Layer[]                // BACK-TO-FRONT: first item is drawn at the back
}

# Canvas
Design canvas is 800 × 450 px (16:9). (0,0) is top-left, (400,225) is the centre. x/y are the CENTRE of each layer. Keep important content inside a 40 px safe margin. MotionFX scales everything to the user's real resolution.

# Layer
Every layer has:
- kind: ${LAYER_KINDS.join(' | ')}
- name: string (meaningful, shown in the layers panel)
- x, y, width, height: numbers (px, design canvas). width/height also define the box of text, charts, particles etc.
- rotation (deg), opacity (0..1), scale (1 = 100%) — optional static values
- start, end: seconds the layer is alive on the timeline (default: whole composition)
- animate: optional list of motion presets [presetId, startSeconds, durationSeconds?]. Presets: ${presetsText}
  "in" presets end at the layer's resting position, "out" presets start from it.
- keyframes: optional { prop: [[time, value, easing?], ...] } for custom animation. Easing applies to the segment that STARTS at that keyframe.
  Props: ${Object.entries(KEYFRAME_PROPS).map(([k, v]) => `${k} (${v.min}..${v.max}, ${v.note})`).join('; ')}
  Easings: ${EASINGS.join(', ')}
  Keyframes and presets can be combined; a keyframe track overrides the preset on the same prop.
- filters: optional FX stack, array of { type, ...params }. Types: ${FILTER_TYPES.join(', ')}. Params: ${Object.entries(FILTER_PARAMS).map(([k, v]) => `${k} (${describe(v)})`).join('; ')}
- kind "group": has "children" (Layer[], back-to-front) authored in CANVAS coordinates, plus optional x/y (pivot, default canvas centre). animate/keyframes on the group move, fade and scale all children together. Groups can nest.
- kind "sound": a sound effect cue; set soundEffect, start, end, audioVolume.

Kind-specific fields (only use the fields listed for that kind; everything is optional and has good defaults):

Available fonts (fontFamily / btnFontFamily): ${FONT_NAMES.join(', ')}.

${fieldsText}

Notes:
- Shapes with built-in progress (bar, branching, pathFollower, array, card, pathDraw, button, cursor, graph) animate from 0→100 over ~2 s by default; set the matching progress keyframes (e.g. graphProgress) to control when it plays.
- Text effects animate with textProgress keyframes 0→100; if you set textEffect and no textProgress keyframes, it plays over the first 2 s of the layer.
- "line" draws a horizontal line of the given width; use stroke + borderWidth for its colour and thickness.

# Design rules
- Plan a short story: intro (0–1 s), main beat, optional outro in the last ~0.6 s.
- Stagger entrances by 0.1–0.3 s; never start everything at t=0. Hold key frames long enough to read (≥1.2 s for a headline).
- Use a restrained palette: one background, 1–2 accents, readable contrast. Text colour is "fill".
- Prefer presets and built-in kinds over many raw keyframes. Group related elements.
- Typical scene: 4–15 layers. Never more than 60. Add 1–4 sound cues on key moments when it fits.
- Everything must stay within the composition duration.

# Example
${JSON.stringify(EXAMPLE)}
`;

/** Wraps the user's request with the canvas facts the model needs. */
export function buildUserMessage(prompt: string, opts: { duration?: number; aspect: string }): string {
  return [
    `Create a motion graphics scene for this request:\n"""${prompt.trim()}"""`,
    opts.duration ? `Target duration: ${opts.duration} seconds.` : '',
    `Output aspect: ${opts.aspect} (design on the 800×450 canvas regardless).`,
    'Reply with the Scene Spec JSON only.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildRepairMessage(errors: string[]): string {
  return `Your JSON could not be used:\n- ${errors.slice(0, 15).join('\n- ')}\nReply again with the complete, corrected Scene Spec JSON only.`;
}
