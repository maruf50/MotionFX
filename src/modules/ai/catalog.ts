/* ==========================================================================
   AI Scene Spec — field catalog
   Single source of truth for what an AI provider may set on a layer.
   It drives both the system prompt (what the model is told it can use)
   and validation (what is kept, clamped or dropped).
   ========================================================================== */
import type {
  ArrayAnimType,
  ArrayItemShape,
  BarShape,
  BlendMode,
  BorderStyle,
  BranchCurvature,
  BranchDirection,
  BranchEndShape,
  ButtonAnimation,
  ButtonIcon,
  ButtonIconPosition,
  ButtonStyle,
  CardAnimType,
  CardShape,
  CursorClickAnim,
  CursorPathMode,
  CursorType,
  EasingType,
  FollowerType,
  GraphType,
  LayerFilterType,
  LoopBehavior,
  ParticleMode,
  ParticleShape,
  PathAnimStyle,
  PathDrawTextAnim,
  PathDrawType,
  ShapeType,
  SoundEffectType,
  TimerDigitAnim,
  TimerFormat,
  TimerMode,
  TimerStyle,
  TextAlign,
  TextEffect,
  AnimatableProp,
} from '@/types/motion';
import { MOTION_PRESETS } from '@/modules/presets/motionPresets';
import { GOOGLE_FONTS_CATALOG } from '@/modules/fonts/googleFonts';

export type FieldSpec =
  | { t: 'num'; min: number; max: number; int?: boolean; note?: string }
  | { t: 'enum'; values: readonly string[]; note?: string }
  | { t: 'str'; max?: number; note?: string }
  | { t: 'color'; note?: string }
  | { t: 'bool'; note?: string }
  | { t: 'colors'; note?: string }
  /** structured value, validated by a dedicated sanitizer in validate.ts */
  | { t: 'json'; note: string };

/* ---------------- Enumerations (checked against the editor's types) ---------------- */

export const SHAPE_KINDS = [
  'rect', 'circle', 'star', 'polygon', 'pill', 'line', 'bar', 'branching', 'pathFollower',
  'array', 'card', 'pathDraw', 'button', 'cursor', 'graph', 'particles', 'timer',
] as const satisfies readonly ShapeType[];
export type ShapeKind = (typeof SHAPE_KINDS)[number];
export const LAYER_KINDS = ['text', ...SHAPE_KINDS, 'group', 'sound'] as const;
export type LayerKind = (typeof LAYER_KINDS)[number];

export const EASINGS = [
  'linear', 'easeOutCubic', 'easeInOutCubic', 'backOut', 'elastic', 'bounce', 'easeInCubic',
  'easeInOutSine', 'expoOut', 'expoInOut', 'circOut', 'anticipate', 'steps',
] as const satisfies readonly EasingType[];

export const TEXT_EFFECTS = [
  'none', 'typewriter', 'morph', 'wave', 'cascade', 'neonPulse', 'fadeUp', 'tracking', 'flicker',
  'scaleIn', 'counter',
] as const satisfies readonly TextEffect[];

const LOOPS = [
  'none', 'pulse', 'float', 'spin', 'swing', 'heartbeat', 'bounce', 'shake', 'orbit', 'blink',
  'breathe', 'jelly',
] as const satisfies readonly LoopBehavior[];

const BLENDS = [
  'source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
  'hard-light', 'soft-light', 'difference', 'exclusion', 'lighter',
] as const satisfies readonly BlendMode[];

export const FILTER_TYPES = [
  'blur', 'glow', 'wave', 'blackAndWhite', 'glitch', 'noise', 'shatter', 'wobble', 'dropShadow',
  'colorAdjust', 'pixelate', 'rgbSplit', 'sepia', 'invert', 'hueCycle', 'strobe', 'shine',
  'longShadow', 'outline',
] as const satisfies readonly LayerFilterType[];

export const SOUND_EFFECTS = [
  'whoosh', 'click', 'jump', 'fade', 'grow', 'pop', 'chime', 'impact', 'laser', 'swish',
  'ambientBed', 'typing', 'shimmer', 'riser',
] as const satisfies readonly SoundEffectType[];

export const PRESET_IDS = MOTION_PRESETS.map((p) => p.id);
export const FONT_NAMES = GOOGLE_FONTS_CATALOG.map((f) => f.name);

/** Keyframable properties and their value domain (positions are canvas px on the 800×450 design canvas). */
export const KEYFRAME_PROPS: Record<AnimatableProp, { min: number; max: number; note: string }> = {
  x: { min: -1600, max: 2400, note: 'px' },
  y: { min: -900, max: 1350, note: 'px' },
  scaleX: { min: -10, max: 10, note: '1 = 100%' },
  scaleY: { min: -10, max: 10, note: '1 = 100%' },
  rotation: { min: -3600, max: 3600, note: 'degrees' },
  opacity: { min: 0, max: 1, note: '0..1' },
  textProgress: { min: 0, max: 100, note: 'text effect progress %' },
  barPercentage: { min: 0, max: 100, note: 'bar fill %' },
  branchGrowth: { min: 0, max: 100, note: 'branch growth %' },
  followerProgress: { min: 0, max: 100, note: 'path follower progress %' },
  arrayProgress: { min: 0, max: 100, note: 'array reveal %' },
  cardProgress: { min: 0, max: 100, note: 'card stack motion %' },
  cardFocus: { min: 1, max: 30, note: '1-based focused card (scroll/coverflow)' },
  pathDrawProgress: { min: 0, max: 100, note: 'path draw %' },
  buttonProgress: { min: 0, max: 100, note: 'button animation %' },
  cursorProgress: { min: 0, max: 100, note: 'cursor travel %' },
  filterIntensity: { min: 0, max: 100, note: 'FX stack mix %' },
  graphProgress: { min: 0, max: 100, note: 'chart reveal %' },
  audioVolume: { min: 0, max: 100, note: 'sound volume' },
  audioPitch: { min: 0.5, max: 2, note: 'sound pitch' },
  loopSpeed: { min: 0, max: 6, note: 'loopBehavior cycles per second (0 = paused)' },
  loopAmount: { min: -300, max: 300, note: 'loopBehavior strength %; negative reverses spin/orbit' },
};

/* ---------------- Field groups ---------------- */

const n = (min: number, max: number, note?: string): FieldSpec => ({ t: 'num', min, max, note });
const i = (min: number, max: number, note?: string): FieldSpec => ({ t: 'num', min, max, int: true, note });
const e = (values: readonly string[], note?: string): FieldSpec => ({ t: 'enum', values, note });
const s = (max = 200, note?: string): FieldSpec => ({ t: 'str', max, note });
const c = (note?: string): FieldSpec => ({ t: 'color', note });
const b = (note?: string): FieldSpec => ({ t: 'bool', note });

export interface FieldGroup {
  title: string;
  /** which layer kinds can use these fields ('*' = every visual layer) */
  kinds: readonly LayerKind[] | '*';
  fields: Record<string, FieldSpec>;
}

export const FIELD_GROUPS: FieldGroup[] = [
  {
    title: 'Appearance (all visual layers)',
    kinds: '*',
    fields: {
      fill: c('main fill colour; for text this is the text colour'),
      fillAlpha: n(0, 100, '%'),
      stroke: c('border / outline colour'),
      strokeAlpha: n(0, 100, '%'),
      borderWidth: n(0, 40),
      borderRadius: n(0, 400),
      borderStyle: e(['solid', 'dashed', 'dotted', 'none'] as const satisfies readonly BorderStyle[]),
      animateDash: b('marching-ants dashed border'),
      easing: e(EASINGS, 'default easing for this layer\'s keyframes'),
      blendMode: e(BLENDS),
      sides: i(3, 12, 'star points / polygon sides'),
    },
  },
  {
    title: 'Procedural motion (all visual layers)',
    kinds: '*',
    fields: {
      loopBehavior: e(LOOPS, 'continuous idle motion on top of keyframes'),
      loopSpeed: n(0.1, 6, 'cycles per second'),
      loopAmount: n(-300, 300, 'strength %; negative reverses spin/orbit direction'),
      wiggleEnabled: b(),
      wiggleAmount: n(0, 200, 'px'),
      wiggleRotation: n(0, 90, 'deg'),
      wiggleScale: n(0, 50, '%'),
      wiggleFrequency: n(0.1, 12),
      echoEnabled: b('motion trail of delayed copies'),
      echoCount: i(1, 12),
      echoDelay: n(0.01, 0.4, 's'),
      echoFalloff: n(0.2, 0.95),
    },
  },
  {
    title: 'In/out transitions (applied automatically at the layer\'s start/end)',
    kinds: '*',
    fields: {
      fadeInOut: b(), fadeDuration: n(0.05, 5, 's'), fadeInOnly: b(), fadeOutOnly: b(),
      fadeEasing: e(EASINGS),
      slideInOut: b(), slideDirection: e(['left', 'right', 'up', 'down']), slideDistance: n(0, 800, 'px'),
      slideDuration: n(0.05, 5, 's'), slideInOnly: b(), slideOutOnly: b(),
      scaleInOut: b(), scaleDuration: n(0.05, 5, 's'), scaleStartValue: n(0, 3), scaleInOnly: b(), scaleOutOnly: b(),
    },
  },
  {
    title: 'Text',
    kinds: ['text'],
    fields: {
      text: s(400, 'use \\n for line breaks'),
      morphTarget: s(200, 'second text for the "morph" effect'),
      fontSize: n(6, 400),
      fontFamily: e(FONT_NAMES),
      fontWeight: i(100, 900),
      fontStyle: e(['normal', 'italic']),
      textEffect: e(TEXT_EFFECTS, 'animated by textProgress 0→100 keyframes'),
      textSpeed: n(0.25, 5),
      textAlign: e(['left', 'center', 'right'] as const satisfies readonly TextAlign[]),
      letterSpacing: n(-10, 60, 'px'),
      lineHeight: n(0.8, 3),
      textUppercase: b(),
      textShadowColor: c(), textShadowBlur: n(0, 60), textShadowOffsetX: n(-60, 60), textShadowOffsetY: n(-60, 60),
      textStagger: n(0.1, 1.5),
      counterFrom: n(-1e9, 1e9, 'counter effect start'), counterTo: n(-1e9, 1e9), counterDecimals: i(0, 4),
      counterPrefix: s(12), counterSuffix: s(12), counterSeparator: b(),
    },
  },
  {
    title: 'Progress bar (kind "bar")',
    kinds: ['bar'],
    fields: {
      barShape: e(['horizontal', 'vertical', 'radial', 'pill'] as const satisfies readonly BarShape[]),
      barPercentage: n(0, 100), barTrackColor: c(), barFillColor: c(), barShowLabel: b(), barLabelColor: c(),
      barFontSize: n(6, 120), barThickness: n(2, 120),
    },
  },
  {
    title: 'Branching tree (kind "branching")',
    kinds: ['branching'],
    fields: {
      branchCount: i(1, 16), branchLength: n(10, 600), branchSpread: n(10, 600), branchTrunkLength: n(0, 400),
      branchCurvature: e(['curved', 'straight', 'stepped'] as const satisfies readonly BranchCurvature[]),
      branchDirection: e(['right', 'left', 'up', 'down', 'radial'] as const satisfies readonly BranchDirection[]),
      branchEndShape: e(['circle', 'dot', 'arrow', 'square', 'none'] as const satisfies readonly BranchEndShape[]),
      branchEndSize: n(0, 40), branchStagger: b(), branchGrowTrunk: b(),
    },
  },
  {
    title: 'Objects moving along a curve (kind "pathFollower")',
    kinds: ['pathFollower'],
    fields: {
      followerCount: i(1, 40),
      followerType: e(['circle', 'star', 'rect', 'arrow', 'emoji', 'sparkle'] as const satisfies readonly FollowerType[]),
      followerEmoji: s(8), followerSize: n(2, 120), followerColor: c(), followerSpeed: n(0.3, 20, 's per cycle'),
      followerSpacing: n(0, 1), followerOrientToPath: b(), showPathTrack: b(), pathTrackColor: c(),
      pathTrackWidth: n(0, 20), pathTrackDashed: b(),
      pathPoints: { t: 'json', note: 'array of {x,y} (+ optional cp1x,cp1y,cp2x,cp2y bezier handles), coordinates RELATIVE to the layer centre' },
    },
  },
  {
    title: 'Grid / matrix of items (kind "array")',
    kinds: ['array'],
    fields: {
      arrayRows: i(1, 20), arrayCols: i(1, 20), arrayGap: n(0, 100), arrayItemSize: n(2, 200),
      arrayShape: e(['circle', 'square', 'rounded', 'star', 'dot', 'emoji', 'ring', 'triangle', 'diamond', 'hexagon'] as const satisfies readonly ArrayItemShape[]),
      arrayCustomEmoji: s(8),
      arrayAnimType: e(['pop', 'fade', 'drop', 'wave', 'ripple', 'snake'] as const satisfies readonly ArrayAnimType[]),
      arrayAnimDuration: n(0.2, 20), arrayAnimStagger: n(0, 1), arrayAnimLoop: e(['loop', 'pingpong', 'once']),
      arrayRandomColor: b(), arrayRandomSize: b(), arrayRandomRotation: b(),
    },
  },
  {
    title: 'Card stack / carousel (kind "card")',
    kinds: ['card'],
    fields: {
      cardCount: i(1, 30),
      cardAnimType: e(['circularArray', 'linearArray', 'fallingStack', 'stackSpread', 'queue', 'stack', 'fan', 'swipe', 'stackShift', 'cascade', 'flip', 'float', 'scrollHorizontal', 'scrollVertical', 'coverflow', 'dealOut', 'shuffle', 'grid'] as const satisfies readonly CardAnimType[]),
      cardShape: e(['squircle', 'rounded', 'rect', 'circle', 'pill', 'triangle', 'star', 'hexagon', 'chamfer', 'glass'] as const satisfies readonly CardShape[]),
      cardColor: c(), cardGradientEnd: c(), cardBorderColor: c(), cardBorderWidth: n(0, 20), cardBorderRadius: n(0, 200),
      cardSpread: n(0, 300), cardAnimDuration: n(0.2, 20), cardAnimLoop: e(['loop', 'pingpong', 'once']),
      cardShowContent: b('show title/subtitle/badge text on cards'), cardFontScale: n(0.5, 2.5), cardShadow: b(),
      cardItems: { t: 'json', note: 'array of {title, subtitle, badge, color, gradientEnd, textColor}, one per card' },
    },
  },
  {
    title: 'Self-drawing line with optional text on the path (kind "pathDraw")',
    kinds: ['pathDraw'],
    fields: {
      pathDrawType: e(['arc', 'wave', 'spiral', 'infinity', 'straight'] as const satisfies readonly PathDrawType[]),
      pathDrawStrokeWidth: n(0.5, 40), pathDrawColor: c(), pathDrawDashed: b(), pathDrawArrow: b(),
      pathAnimStyle: e(['writeOn', 'laserBeam', 'dashFlow', 'pulseGlow', 'dualDraw'] as const satisfies readonly PathAnimStyle[]),
      pathDrawText: s(120, 'empty string = no text'), pathDrawTextFontSize: n(6, 120), pathDrawTextColor: c(),
      pathDrawTextAnimation: e(['reveal', 'travel', 'wave', 'typewriter', 'none'] as const satisfies readonly PathDrawTextAnim[]),
    },
  },
  {
    title: 'UI button (kind "button")',
    kinds: ['button'],
    fields: {
      btnStyle: e(['pill', 'rounded', 'rect', 'chamfer', 'gradient', 'outline', 'glass', 'floating', 'toggle'] as const satisfies readonly ButtonStyle[]),
      btnText: s(60), btnSubtext: s(80), btnFontSize: n(6, 120), btnFontFamily: e(FONT_NAMES),
      btnIcon: e(['arrow', 'check', 'sparkle', 'plus', 'play', 'heart', 'bell', 'star', 'download', 'external', 'cart', 'customEmoji', 'none'] as const satisfies readonly ButtonIcon[]),
      btnIconPosition: e(['left', 'right', 'iconOnly'] as const satisfies readonly ButtonIconPosition[]),
      btnCustomEmoji: s(8), btnColor: c(), btnGradientEnd: c(), btnTextColor: c(), btnBorderColor: c(),
      btnBorderRadius: n(0, 200), btnGlow: b(), btnGlowColor: c(),
      btnAnimation: e(['pulseGlow', 'shimmer', 'clickPress', 'bounce', 'ripple', 'toggleSwitch'] as const satisfies readonly ButtonAnimation[]),
      btnAnimSpeed: n(0.1, 10),
    },
  },
  {
    title: 'Animated mouse cursor (kind "cursor")',
    kinds: ['cursor'],
    fields: {
      cursorType: e(['triangle', 'pointer', 'hand', 'crosshair', 'beam', 'glowDot'] as const satisfies readonly CursorType[]),
      cursorColor: c(), cursorSize: n(6, 160),
      cursorPathMode: e(['linear', 'orbit', 'customPath', 'float'] as const satisfies readonly CursorPathMode[]),
      cursorPathDuration: n(0.2, 30),
      cursorClickAnim: e(['ripple', 'press', 'burst', 'none'] as const satisfies readonly CursorClickAnim[]),
      cursorClickTimes: s(80, 'comma separated seconds, e.g. "0.8, 1.8"'),
      cursorTrail: b(), showCursorPath: b(), cursorPathColor: c(),
      pathPoints: { t: 'json', note: 'cursor route for customPath mode: array of {x,y} RELATIVE to the layer centre' },
    },
  },
  {
    title: 'Chart (kind "graph")',
    kinds: ['graph'],
    fields: {
      graphType: e(['column', 'bar', 'line', 'area', 'pie', 'combo'] as const satisfies readonly GraphType[]),
      graphData: { t: 'json', note: 'array of {label, value, color?, secondaryValue?}' },
      graphShowCard: b(), graphShowLabels: b(), graphShowValues: b(), graphShowGrid: b(), graphShowAxes: b(),
      graphShowLegend: b(), graphShowDots: b(), graphLineCurvature: e(['straight', 'smooth', 'step']),
      graphLineWidth: n(0.5, 20), graphBarRadius: n(0, 40), graphDonutHole: n(0, 80),
      graphGridColor: c(), graphAxisColor: c(), graphTextColor: c(), graphFontScale: n(0.5, 2.5),
    },
  },
  {
    title: 'Particle system (kind "particles"; width/height = emission area)',
    kinds: ['particles'],
    fields: {
      particleMode: e(['confetti', 'burst', 'fireworks', 'snow', 'rain', 'bubbles', 'sparkle', 'fireflies', 'starfield', 'smoke'] as const satisfies readonly ParticleMode[]),
      particleShape: e(['circle', 'square', 'star', 'streak', 'heart', 'mixed'] as const satisfies readonly ParticleShape[]),
      particleCount: i(5, 400), particleColors: { t: 'colors', note: 'array of colours' }, particleSize: n(1, 80),
      particleSizeVariance: n(0, 1), particleSpeed: n(0.1, 5), particleGravity: n(-2, 3), particleSpread: n(10, 360),
      particleLifetime: n(0.3, 8), particleLoop: b(), particleInterval: n(0.1, 10), particleSpin: b(),
      particleFade: b(), particleGlow: b(),
    },
  },
  {
    title: 'Timer / countdown (kind "timer"; counts from the layer start, size comes from timerFontSize)',
    kinds: ['timer'],
    fields: {
      timerMode: e(['countdown', 'countup'] as const satisfies readonly TimerMode[]),
      timerStart: n(0, 864000, 'seconds shown when the layer starts'),
      timerEnd: n(0, 864000, 'seconds where it stops (count-up: 0 = never)'),
      timerSpeed: n(0.01, 1000, 'timer seconds per real second; use >1 to fit a long countdown into a short clip'),
      timerFormat: e(['auto', 'ss', 'mm:ss', 'hh:mm:ss', 'dd:hh:mm:ss'] as const satisfies readonly TimerFormat[]),
      timerShowMs: b(), timerShowLabels: b(),
      timerStyle: e(['plain', 'cards', 'flip', 'ring'] as const satisfies readonly TimerStyle[]),
      timerDigitAnim: e(['none', 'roll', 'pop'] as const satisfies readonly TimerDigitAnim[]),
      fontFamily: e(FONT_NAMES), fontWeight: i(100, 900),
      timerFontSize: n(8, 240), timerColor: c(), timerLabelColor: c(), timerCardColor: c(), timerRingColor: c(),
      timerTrackColor: c(), timerRingThickness: n(1, 40), timerWarnAt: n(0, 600), timerWarnColor: c(), timerEndBlink: b(),
    },
  },
  {
    title: 'Sound cue (kind "sound"; no x/y/size, uses start/end)',
    kinds: ['sound'],
    fields: {
      soundEffect: e(SOUND_EFFECTS),
      audioVolume: n(0, 100),
      audioPitch: n(0.5, 2),
    },
  },
];

/** Every field name an AI layer may use, with the kinds allowed to use it. */
export const FIELD_INDEX: Map<string, { spec: FieldSpec; kinds: readonly LayerKind[] | '*' }[]> = (() => {
  const m = new Map<string, { spec: FieldSpec; kinds: readonly LayerKind[] | '*' }[]>();
  FIELD_GROUPS.forEach((g) =>
    Object.entries(g.fields).forEach(([k, spec]) => {
      const list = m.get(k) || [];
      list.push({ spec, kinds: g.kinds });
      m.set(k, list);
    })
  );
  return m;
})();

/** Filter parameters accepted inside a `filters` entry (all optional). */
export const FILTER_PARAMS: Record<string, FieldSpec> = {
  intensity: n(0, 100),
  blurRadius: n(1, 60), glowColor: c(), glowRadius: n(5, 60), glowStrength: n(1, 3),
  waveFrequency: n(1, 20), waveAmplitude: n(2, 50), waveSpeed: n(1, 15), waveDirection: e(['horizontal', 'vertical']),
  bwContrast: n(50, 200), bwBrightness: n(50, 200),
  glitchAmount: n(2, 40), glitchSlices: n(3, 20), glitchSpeed: n(1, 30), glitchRgb: b(),
  noiseDensity: n(10, 100), noiseColor: b(), noiseSize: n(1, 6), noiseAnimated: b(),
  shatterPieces: n(4, 36), shatterSpread: n(10, 200), shatterRotation: n(0, 100),
  wobbleAmount: n(2, 30), wobbleSpeed: n(1, 20),
  shadowColor: c(), shadowOffsetX: n(-80, 80), shadowOffsetY: n(-80, 80), shadowBlur: n(0, 60),
  adjBrightness: n(0, 200), adjContrast: n(0, 200), adjSaturation: n(0, 300), adjHue: n(-180, 180),
  pixelSize: n(2, 40),
  splitAmount: n(1, 40), splitAngle: n(0, 360), splitAnimated: b(),
  hueSpeed: n(1, 30),
  strobeRate: n(1, 20), strobeMinOpacity: n(0, 100),
  shineColor: c(), shineWidth: n(10, 200), shineAngle: n(-80, 80), shineInterval: n(0.5, 6),
  longShadowColor: c(), longShadowLength: n(4, 200), longShadowAngle: n(0, 360), longShadowFade: b(),
  outlineColor: c(), outlineWidth: n(1, 20),
};
