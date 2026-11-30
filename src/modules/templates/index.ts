import { CardItem, EasingType, Keyframe, Layer, LayerFilterItem, MotionTemplate } from '@/types/motion';
import { uid } from '../keyframes/evaluator';
import { MOTION_PRESETS, applyPresetToLayer } from '../presets/motionPresets';

/* ==========================================================================
   Template authoring helpers
   All templates are authored on the 800 × 450 design canvas; the engine scales
   them to the active resolution when they are opened.

   Structure: every scene is a real group layer. Children use local coordinates,
   so moving / fading / scaling a group moves everything inside it — exactly how
   you'd build it by hand in the editor.
   ========================================================================== */

type KF = [time: number, value: number, easing?: EasingType];

/** Keyframe list from tuples: kf([0, 0, 'expoOut'], [1, 100]) */
const kf = (...pts: KF[]): Keyframe[] =>
  pts.map(([time, value, easing]) => (easing ? { time, value, easing } : { time, value }));

type LayerInit = Partial<Layer> & { name: string };

/** Base layer with sensible defaults. Positions are written as single keyframes so group-import & re-timing work. */
function layer(p: LayerInit): Layer {
  const { x = 400, y = 225, ...rest } = p;
  const base: Layer = {
    id: uid('tpl'),
    type: 'shape',
    shapeType: 'rect',
    visible: true,
    width: 100,
    height: 100,
    fill: '#ffffff',
    stroke: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    borderStyle: 'none',
    animateDash: false,
    easing: 'easeOutCubic',
    x,
    y,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    ...rest,
    keyframes: { ...(rest.keyframes || {}) },
  };
  if (!base.keyframes.x?.length) base.keyframes.x = [{ time: 0, value: x }];
  if (!base.keyframes.y?.length) base.keyframes.y = [{ time: 0, value: y }];
  return base;
}

/** Text layer helper */
function text(p: LayerInit & { text: string }): Layer {
  return layer({
    type: 'text',
    shapeType: undefined,
    fontFamily: 'Inter',
    fontWeight: 700,
    fontSize: 32,
    fill: '#ffffff',
    textAlign: 'center',
    width: 300,
    height: 60,
    ...p,
  });
}

let fxId = 0;
const fx = (f: Partial<LayerFilterItem> & { type: LayerFilterItem['type'] }): LayerFilterItem => ({
  id: `tplfx_${++fxId}`,
  enabled: true,
  intensity: 100,
  ...f,
});

/** Applies a motion preset (from the Quick Animate library) at an absolute time. */
function withPreset(l: Layer, presetId: string, start: number, compDuration: number, duration?: number): Layer {
  const preset = MOTION_PRESETS.find((p) => p.id === presetId);
  if (!preset) return l;
  return applyPresetToLayer(l, preset, { start, duration: duration ?? preset.defaultDuration, compDuration });
}

type Step = [presetId: string, start: number, duration?: number];
/** Chains several presets: animate(layer, D, ['popIn', 0.4], ['fadeOut', 4.2, 0.5]) */
function animate(l: Layer, compDuration: number, ...steps: Step[]): Layer {
  return steps.reduce((acc, [id, start, dur]) => withPreset(acc, id, start, compDuration, dur), l);
}

/* ---------------- Groups ---------------- */

interface GroupBlock {
  kind: 'group';
  layer: Layer;
  /** back-to-front */
  children: Item[];
}
type Item = Layer | GroupBlock;
const isBlock = (i: Item): i is GroupBlock => (i as GroupBlock).kind === 'group';

/** A real group layer. `children` use coordinates local to the group's position. */
function group(p: LayerInit, ...children: Item[]): GroupBlock {
  return {
    kind: 'group',
    layer: layer({ type: 'group', shapeType: undefined, isGroup: true, expanded: true, fill: 'transparent', width: 200, height: 120, ...p }),
    children,
  };
}

/** Shift an item from world coordinates into a parent's local space. */
function localize(item: Item, ox: number, oy: number): Item {
  const l = isBlock(item) ? item.layer : item;
  const shifted: Layer = {
    ...l,
    x: (l.x ?? 0) - ox,
    y: (l.y ?? 0) - oy,
    keyframes: {
      ...l.keyframes,
      x: (l.keyframes.x || []).map((k) => ({ ...k, value: k.value - ox })),
      y: (l.keyframes.y || []).map((k) => ({ ...k, value: k.value - oy })),
    },
  };
  return isBlock(item) ? { ...item, layer: shifted } : shifted;
}

/** Scene group centred on the canvas; children are authored in canvas (world) coordinates. */
function scene(p: LayerInit, ...children: Item[]): GroupBlock {
  return group({ x: 400, y: 225, width: 800, height: 450, ...p }, ...children.map((c) => localize(c, 400, 225)));
}

/** Animate a group block's own layer with presets */
function animateGroup(g: GroupBlock, compDuration: number, ...steps: Step[]): GroupBlock {
  return { ...g, layer: animate(g.layer, compDuration, ...steps) };
}

/** Flatten back-to-front items into the front-first layer stack (groups sit right above their children). */
function stack(...items: Item[]): Layer[] {
  const out: Layer[] = [];
  const walk = (list: Item[], parent?: Layer) => {
    [...list].reverse().forEach((it) => {
      const l = isBlock(it) ? it.layer : it;
      const placed: Layer = parent
        ? {
            ...l,
            parentId: parent.id,
            groupId: parent.id,
            startTime: l.startTime ?? parent.startTime,
            endTime: l.endTime ?? parent.endTime,
          }
        : l;
      out.push(placed);
      if (isBlock(it)) walk(it.children, placed);
    });
  };
  walk(items);
  return out;
}

/** Sound effect layer */
function sfx(name: string, effect: Layer['soundEffect'], start: number, length: number, volume: number, D: number): Layer {
  return {
    id: uid('tpl_sfx'),
    name: `♪ ${name}`,
    type: 'audio',
    visible: true,
    soundEffect: effect,
    audioType: effect === 'ambientBed' ? 'music' : 'sfx',
    audioVolume: volume,
    audioPitch: 1,
    audioLoop: false,
    audioMuted: false,
    startTime: start,
    endTime: Math.min(D, start + length),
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
/** All sound cues in one tidy (collapsed) group */
function soundGroup(D: number, cues: [string, Layer['soundEffect'], number, number, number][]): GroupBlock {
  return group(
    { name: '♪ Sound Design', x: 0, y: 0, width: 10, height: 10, startTime: 0, endTime: D, expanded: false },
    ...cues.map(([n, e, s, l, v]) => sfx(n, e, s, l, v, D))
  );
}

/** Centre x for single-line text so it starts at `left` (measured with canvas when available) */
let measureCtx: CanvasRenderingContext2D | null = null;
const leftX = (str: string, left: number, size: number, k = 0.56, weight = 500): number => {
  if (typeof document !== 'undefined') {
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    if (measureCtx) {
      measureCtx.font = `${weight} ${size}px "Inter", system-ui, sans-serif`;
      return left + measureCtx.measureText(str).width / 2;
    }
  }
  return left + (str.length * size * k) / 2;
};

/* ==========================================================================
   Design tokens — flat colours, one accent per piece, hairline strokes
   ========================================================================== */
const INK = '#0c0c0e';
const INK_2 = '#141417';
const SUB = '#1c1c21';
const LINE_D = '#25252b';
const LINE_D2 = '#34343c';
const PAPER = '#f3f2ef';
const CARD_L = '#ffffff';
const LINE_L = '#e4e2dd';
const TEXT_D = '#f4f4f5';
const MUTED_D = '#8b8b94';
const TEXT_L = '#111111';
const MUTED_L = '#6f6f6f';
const BLUE = '#3b6cff';
const ORANGE = '#ff5a1f';

/** Flat panel with a 1px hairline border (centred on its group's origin by default) */
function panel(p: LayerInit & { dark?: boolean }): Layer {
  const { dark = true, ...rest } = p;
  return layer({
    shapeType: 'rect',
    fill: dark ? INK_2 : CARD_L,
    stroke: dark ? LINE_D : LINE_L,
    borderWidth: 1,
    borderStyle: 'solid',
    borderRadius: 16,
    x: 0,
    y: 0,
    ...rest,
  });
}

/** Card-stack layer whose cards display scene groups / layers */
function cardDeck(p: LayerInit & { sources: string[]; color?: string; border?: string }): Layer {
  const { sources, color = INK_2, border = LINE_D2, ...rest } = p;
  const items: CardItem[] = sources.map((id, i) => ({ id: `ci_${i}_${id}`, title: '', sourceLayerId: id, sourceFit: 'contain' }));
  return layer({
    shapeType: 'card',
    fill: color,
    stroke: 'transparent',
    cardItems: items,
    cardCount: items.length,
    cardColor: color,
    cardGradientEnd: color,
    cardShape: 'rounded',
    cardBorderRadius: 14,
    cardBorderWidth: 1,
    cardBorderColor: border,
    cardShowContent: false,
    ...rest,
  });
}

/* ==========================================================================
   1. SaaS Product Launch — calm hero, quiet dashboard, one decisive click
   ========================================================================== */
const SAAS_D = 8;
function saasLaunch(): Layer[] {
  const D = SAAS_D;

  const copy = group(
    { name: 'Hero Copy', x: 220, y: 236, width: 340, height: 300 },
    animate(layer({ name: 'Badge Outline', shapeType: 'pill', width: 176, height: 28, x: 0, y: -128, fill: 'transparent', stroke: LINE_D, borderWidth: 1, borderStyle: 'solid' }), D, ['fadeIn', 0.1, 0.5]),
    animate(text({ name: 'Badge Text', text: 'Nova 2.0 — now available', fontSize: 11.5, fontWeight: 500, fill: MUTED_D, x: 0, y: -128 }), D, ['fadeIn', 0.1, 0.5]),
    text({
      name: 'Headline', text: 'Ship faster.\nScale calmly.', fontSize: 44, fontWeight: 700, letterSpacing: -1.5, lineHeight: 1.08, fill: TEXT_D, x: 0, y: -56,
      textEffect: 'fadeUp', textStagger: 0.45, keyframes: { textProgress: kf([0.3, 0, 'linear'], [1.4, 100]) },
    }),
    animate(text({ name: 'Subtitle', text: 'Analytics, automation and reporting\nin one quiet workspace.', fontSize: 14, fontWeight: 400, fill: MUTED_D, lineHeight: 1.5, x: 0, y: 18 }), D, ['slideUpIn', 1.0, 0.7]),
    animate(
      layer({
        name: 'CTA Button', shapeType: 'button', width: 168, height: 44, x: 0, y: 84,
        btnStyle: 'rounded', btnText: 'Start free trial', btnIcon: 'none', btnColor: TEXT_D, btnTextColor: INK,
        btnFontSize: 14, btnFontWeight: 600, btnBorderRadius: 10, btnBorderWidth: 0, btnAnimation: 'clickPress',
        keyframes: { buttonProgress: kf([0, 100], [4.7, 100, 'easeOutCubic'], [4.82, 50, 'easeOutCubic'], [5.0, 100]) },
      }),
      D, ['slideUpIn', 1.4, 0.7]
    ),
    animate(text({ name: 'Fine Print', text: 'No credit card required', fontSize: 11, fontWeight: 400, fill: '#5c5c64', x: 0, y: 128 }), D, ['fadeIn', 1.8])
  );

  // Dashboard: the whole group rises in and floats; children only handle their own reveals
  const dash = animateGroup(
    group(
      { name: 'Dashboard', x: 584, y: 232, width: 300, height: 260, loopBehavior: 'float', loopSpeed: 0.18, loopAmount: 45 },
      panel({ name: 'Panel', width: 300, height: 260 }),
      animate(text({ name: 'Label', text: 'Revenue', fontSize: 12, fontWeight: 500, fill: MUTED_D, x: leftX('Revenue', -130, 12), y: -102 }), D, ['fadeIn', 1.0]),
      animate(
        text({
          name: 'Revenue Counter', text: '', fontSize: 30, fontWeight: 600, letterSpacing: -1, fill: TEXT_D, x: -83, y: -72,
          textEffect: 'counter', counterFrom: 0, counterTo: 84290, counterPrefix: '$', counterSeparator: true,
          keyframes: { textProgress: kf([1.2, 0, 'linear'], [2.9, 100]) },
        }),
        D, ['fadeIn', 1.0]
      ),
      animate(text({ name: 'Growth', text: '+32.4%', fontSize: 12, fontWeight: 600, fill: '#22c55e', x: 119, y: -69 }), D, ['popIn', 2.4, 0.5]),
      layer({
        name: 'Revenue Chart', shapeType: 'graph', width: 260, height: 104, x: 0, y: 6, fill: 'transparent', graphType: 'line',
        graphShowCard: false, graphShowLabels: false, graphShowValues: false, graphShowGrid: false, graphShowAxes: false, graphShowDots: false,
        graphLineWidth: 2, graphLineCurvature: 'smooth',
        graphData: [32, 45, 38, 62, 58, 84, 112].map((v, i) => ({ id: `r${i}`, label: `${i + 1}`, value: v, color: BLUE })),
        keyframes: { graphProgress: kf([1.2, 0, 'easeInOutCubic'], [2.9, 100]) },
      }),
      animate(layer({ name: 'Divider', shapeType: 'rect', width: 260, height: 1, x: 0, y: 68, fill: LINE_D }), D, ['stretchIn', 1.4, 0.6]),
      animate(text({ name: 'Goal Label', text: 'Quarterly goal', fontSize: 11.5, fontWeight: 500, fill: MUTED_D, x: leftX('Quarterly goal', -130, 11.5), y: 90 }), D, ['fadeIn', 1.5]),
      animate(text({ name: 'Goal Value', text: '78%', fontSize: 11.5, fontWeight: 600, fill: TEXT_D, x: 116, y: 90 }), D, ['fadeIn', 1.5]),
      layer({
        name: 'Goal Progress', shapeType: 'bar', width: 260, height: 6, x: 0, y: 110, barShape: 'pill', barShowLabel: false, barFillColor: BLUE, barTrackColor: LINE_D,
        keyframes: { barPercentage: kf([1.6, 0, 'easeInOutCubic'], [3.2, 78]) },
      })
    ),
    D,
    ['slideUpIn', 0.6, 0.9]
  );

  const toast = animateGroup(
    group(
      { name: 'Toast', x: 660, y: 66, width: 188, height: 38 },
      panel({ name: 'Toast Panel', width: 188, height: 38, borderRadius: 10 }),
      layer({ name: 'Status Dot', shapeType: 'circle', width: 7, height: 7, x: -76, y: 0, fill: '#22c55e', loopBehavior: 'pulse', loopSpeed: 1.2, loopAmount: 250 }),
      text({ name: 'Toast Text', text: 'New signup · Acme Inc', fontSize: 12, fontWeight: 500, fill: TEXT_D, x: 8, y: 0 })
    ),
    D,
    ['slideDownIn', 3.0, 0.6],
    ['floatOut', 6.6, 0.5]
  );

  const click = group(
    { name: 'CTA Click', x: 0, y: 0, width: 10, height: 10, startTime: 3.5, endTime: D },
    layer({
      name: 'Click Burst', shapeType: 'particles', width: 160, height: 160, x: 220, y: 320, startTime: 4.75,
      particleMode: 'burst', particleShape: 'circle', particleCount: 12, particleSize: 3.5, particleSizeVariance: 0.2,
      particleSpread: 360, particleGravity: 0, particleLifetime: 0.7, particleLoop: false, particleSpin: false, particleColors: [TEXT_D, BLUE], particleSeed: 7,
    }),
    layer({
      name: 'Cursor', shapeType: 'cursor', width: 60, height: 60,
      cursorType: 'pointer', cursorColor: '#ffffff', cursorSize: 24, cursorPathMode: 'customPath',
      pathPoints: [{ x: 0, y: 0 }, { x: 0, y: 0.5 }], showCursorPath: false, cursorClickAnim: 'none',
      cursorClickTimes: '4.7', cursorClickScale: 0.85, cursorClickDuration: 0.3,
      keyframes: { x: kf([3.6, 780, 'easeInOutCubic'], [4.6, 232]), y: kf([3.6, 440, 'easeInOutCubic'], [4.6, 326]), opacity: kf([3.5, 0], [3.75, 1], [6.2, 1], [6.6, 0]) },
    })
  );

  return stack(
    copy,
    dash,
    toast,
    click,
    soundGroup(D, [
      ['Music Bed', 'ambientBed', 0, D, 35],
      ['Headline Swish', 'swish', 0.3, 0.3, 40],
      ['Dashboard Rise', 'whoosh', 0.6, 0.5, 45],
      ['Toast', 'chime', 3.0, 0.9, 35],
      ['Cursor In', 'swish', 3.6, 0.3, 35],
      ['Click', 'click', 4.7, 0.1, 60],
      ['Burst', 'pop', 4.75, 0.1, 45],
    ])
  );
}

/* ==========================================================================
   2. Logo Reveal — hairline circle, solid mark, wordmark with an accent dot
   ========================================================================== */
const LOGO_D = 5;
function logoReveal(): Layer[] {
  const D = LOGO_D;

  // The lockup group sits at the canvas centre; the mark group slides left inside it
  const mark = animateGroup(
    group(
      { name: 'Logo Mark', x: 0, y: 0, width: 92, height: 92, keyframes: { x: kf([1.6, 0, 'expoInOut'], [2.4, -114]) } },
      layer({ name: 'Mark Tile', shapeType: 'rect', width: 92, height: 92, x: 0, y: 0, borderRadius: 22, fill: TEXT_L }),
      animate(text({ name: 'Mark Glyph', text: 'n', fontSize: 58, fontWeight: 700, fontFamily: 'Space Grotesk', fill: PAPER, x: 0, y: -6 }), D, ['fadeIn', 0.75, 0.4])
    ),
    D,
    ['popIn', 0.45, 0.7]
  );

  const lockup = group(
    { name: 'Logo Lockup', x: 400, y: 225, width: 360, height: 140 },
    mark,
    text({
      name: 'Wordmark', text: 'nova', fontSize: 72, fontWeight: 700, fontFamily: 'Space Grotesk', letterSpacing: -3, fill: TEXT_L, x: 46, y: -11, startTime: 1.9,
      textEffect: 'tracking', keyframes: { textProgress: kf([1.95, 0, 'linear'], [2.9, 100]) },
    }),
    animate(
      layer({ name: 'Accent Dot', shapeType: 'circle', width: 13, height: 13, x: 132, y: 8, fill: ORANGE, startTime: 2.7, loopBehavior: 'breathe', loopSpeed: 0.6, loopAmount: 120 }),
      D, ['popIn', 2.75, 0.5]
    ),
    text({
      name: 'Tagline', text: 'Build the future, faster.', fontSize: 14, fontWeight: 500, fill: MUTED_L, x: 46, y: 43, startTime: 2.6,
      textEffect: 'fadeUp', textStagger: 0.6, keyframes: { textProgress: kf([2.65, 0, 'linear'], [3.5, 100]) },
    })
  );

  return stack(
    layer({
      name: 'Hairline Circle', shapeType: 'circle', width: 170, height: 170, fill: 'transparent', stroke: TEXT_L, borderWidth: 1, borderStyle: 'solid', endTime: 1.8,
      keyframes: { scaleX: kf([0.1, 0.2, 'expoOut'], [1.1, 1]), scaleY: kf([0.1, 0.2, 'expoOut'], [1.1, 1]), opacity: kf([0.1, 0], [0.4, 1], [1.2, 1], [1.7, 0]) },
    }),
    lockup,
    soundGroup(D, [
      ['Circle', 'grow', 0.1, 0.6, 35],
      ['Mark Pop', 'pop', 0.5, 0.1, 50],
      ['Slide', 'swish', 1.6, 0.3, 40],
      ['Wordmark', 'shimmer', 1.95, 1.1, 40],
      ['Dot', 'click', 2.75, 0.1, 55],
    ])
  );
}

/* ==========================================================================
   3. UI Micro-Interactions — three quiet tiles on paper
   ========================================================================== */
const MICRO_D = 5;
function microInteractions(): Layer[] {
  const D = MICRO_D;
  const tile = (name: string, x: number, delay: number, ...children: Item[]) =>
    animateGroup(
      group({ name, x, y: 244, width: 200, height: 220 }, panel({ name: 'Tile', dark: false, width: 200, height: 220, borderRadius: 18 }), ...children),
      D,
      ['slideUpIn', delay, 0.7]
    );
  const label = (t: string, extra: Partial<Layer> = {}) => text({ name: 'Label', text: t, fontSize: 12.5, fontWeight: 500, fill: MUTED_L, x: 0, y: 76, ...extra });

  return stack(
    group(
      { name: 'Title', x: 400, y: 74, width: 400, height: 60 },
      text({ name: 'Heading', text: 'Micro-interactions', fontSize: 24, fontWeight: 700, letterSpacing: -0.8, fill: TEXT_L, x: 0, y: -12, textEffect: 'fadeUp', keyframes: { textProgress: kf([0, 0, 'linear'], [0.8, 100]) } }),
      animate(text({ name: 'Subheading', text: 'Small moments, made with Nova', fontSize: 12.5, fontWeight: 400, fill: MUTED_L, x: 0, y: 16 }), D, ['fadeIn', 0.4])
    ),
    tile(
      'Toggle Tile', 170, 0.3,
      layer({
        name: 'Toggle Switch', shapeType: 'button', width: 84, height: 44, x: 0, y: -16, btnStyle: 'toggle', btnHideText: true,
        btnOnColor: TEXT_L, btnOffColor: '#dcdad5', btnKnobColor: '#ffffff', btnBorderWidth: 0,
        keyframes: { buttonProgress: kf([1.05, 0, 'backOut'], [1.35, 100], [2.85, 100, 'backOut'], [3.15, 0], [4.05, 0, 'backOut'], [4.35, 100]) },
      }),
      label('Dark mode'),
      layer({
        name: 'Tap Cursor', shapeType: 'cursor', width: 40, height: 40, x: 22, y: -4, startTime: 0.7,
        cursorType: 'pointer', cursorColor: TEXT_L, cursorSize: 22, cursorPathMode: 'customPath', pathPoints: [{ x: 0, y: 0 }, { x: 0, y: 0.5 }],
        showCursorPath: false, cursorClickAnim: 'none', cursorClickTimes: '1.0, 2.8, 4.0', cursorClickScale: 0.85, cursorClickDuration: 0.3,
        keyframes: { opacity: kf([0.7, 0], [0.95, 1]) },
      })
    ),
    tile(
      'Like Tile', 400, 0.45,
      layer({
        name: 'Heart Burst', shapeType: 'particles', width: 150, height: 150, x: 0, y: -18, startTime: 1.571,
        particleMode: 'burst', particleShape: 'circle', particleCount: 8, particleSize: 4, particleSizeVariance: 0.2, particleSpread: 360,
        particleGravity: 0, particleLifetime: 0.6, particleLoop: true, particleInterval: 1.4286, particleColors: ['#ff3b30'], particleSpin: false, particleSeed: 5,
      }),
      animate(text({ name: 'Heart', text: '♥', fontSize: 64, fontWeight: 400, fill: '#ff3b30', x: 0, y: -20, loopBehavior: 'heartbeat', loopSpeed: 0.7, loopAmount: 140 }), D, ['popIn', 0.9, 0.6]),
      label('', { name: 'Like Count', textEffect: 'counter', counterFrom: 2400, counterTo: 2481, counterSuffix: ' likes', counterSeparator: true, keyframes: { textProgress: kf([0.9, 0, 'linear'], [3.0, 100]) } })
    ),
    tile(
      'Upload Tile', 630, 0.6,
      animateGroup(
        group(
          { name: 'Progress', x: 0, y: -18, width: 96, height: 96, endTime: 3.2 },
          layer({
            name: 'Upload Ring', shapeType: 'bar', width: 96, height: 96, x: 0, y: 0, barShape: 'radial', barThickness: 4, barFillColor: TEXT_L,
            barTrackColor: '#ebe9e4', barShowLabel: true, barLabelColor: TEXT_L, barFontSize: 17,
            keyframes: { barPercentage: kf([0.9, 0, 'easeInOutCubic'], [2.6, 100]) },
          }),
          label('Uploading…', { y: 94, endTime: 2.7 })
        ),
        D,
        ['popOut', 2.65, 0.35]
      ),
      animateGroup(
        group(
          { name: 'Success', x: 0, y: -18, width: 72, height: 72, startTime: 2.7 },
          layer({ name: 'Success Badge', shapeType: 'circle', width: 72, height: 72, x: 0, y: 0, fill: TEXT_L }),
          text({ name: 'Check Mark', text: '✓', fontSize: 34, fontWeight: 700, fill: '#ffffff', x: 0, y: 0 })
        ),
        D,
        ['popIn', 2.75, 0.55]
      ),
      text({
        name: 'Label · Done', text: 'Upload complete', fontSize: 12.5, fontWeight: 500, fill: TEXT_L, x: 0, y: 76, startTime: 2.7,
        textEffect: 'typewriter', keyframes: { textProgress: kf([2.7, 0, 'linear'], [3.3, 100]) },
      })
    ),
    soundGroup(D, [
      ['Tap 1', 'click', 1.0, 0.1, 55],
      ['Like', 'pop', 1.57, 0.1, 40],
      ['Tap 2', 'click', 2.8, 0.1, 55],
      ['Done', 'chime', 2.75, 0.9, 40],
      ['Like 2', 'pop', 3.0, 0.1, 35],
      ['Tap 3', 'click', 4.0, 0.1, 55],
    ])
  );
}

/* ==========================================================================
   4. Data Story — three numbers and one chart, nothing else
   ========================================================================== */
const DATA_D = 7;
function dataStory(): Layer[] {
  const D = DATA_D;
  const stats = [
    { x: 164, to: 12.4, dec: 1, prefix: '', suffix: 'M', from: 0, label: 'Active users' },
    { x: 400, to: 99.99, dec: 2, prefix: '', suffix: '%', from: 90, label: 'Uptime' },
    { x: 636, to: 48, dec: 0, prefix: '$', suffix: 'M', from: 0, label: 'Annual revenue' },
  ];
  const kpis = stats.map((s, i) => {
    const t0 = 0.5 + i * 0.12;
    return animateGroup(
      group(
        { name: `KPI · ${s.label}`, x: s.x, y: 160, width: 220, height: 96 },
        panel({ name: 'Card', width: 220, height: 96, borderRadius: 14 }),
        text({
          name: 'Value', text: '', fontSize: 32, fontWeight: 600, letterSpacing: -1.2, fill: TEXT_D, x: 0, y: -10,
          textEffect: 'counter', counterFrom: s.from, counterTo: s.to, counterDecimals: s.dec, counterPrefix: s.prefix, counterSuffix: s.suffix,
          keyframes: { textProgress: kf([t0 + 0.3, 0, 'linear'], [t0 + 1.9, 100]) },
        }),
        text({ name: 'Label', text: s.label, fontSize: 11.5, fontWeight: 500, fill: MUTED_D, x: 0, y: 24 })
      ),
      D,
      ['slideUpIn', t0, 0.7]
    );
  });

  const quarters = [18, 24, 29, 33, 38, 44, 51, 63];
  return stack(
    group(
      { name: 'Header', x: 400, y: 50, width: 500, height: 60 },
      animate(text({ name: 'Kicker', text: 'ANNUAL REPORT 2025', fontSize: 10.5, fontWeight: 600, letterSpacing: 3, fill: BLUE, x: 0, y: -18 }), D, ['fadeIn', 0.0, 0.5]),
      text({
        name: 'Headline', text: 'A year of steady growth', fontSize: 28, fontWeight: 600, letterSpacing: -1, fill: TEXT_D, x: 0, y: 16,
        textEffect: 'fadeUp', textStagger: 0.5, keyframes: { textProgress: kf([0.1, 0, 'linear'], [1.0, 100]) },
      })
    ),
    group({ name: 'KPIs', x: 0, y: 0, width: 10, height: 10 }, ...kpis),
    animateGroup(
      group(
        { name: 'Chart', x: 400, y: 330, width: 692, height: 192 },
        panel({ name: 'Panel', width: 692, height: 192, borderRadius: 14 }),
        layer({
          name: 'Quarterly Revenue', shapeType: 'graph', width: 640, height: 160, x: 0, y: 6, fill: 'transparent', graphType: 'column',
          graphShowCard: false, graphShowLabels: true, graphShowValues: true, graphShowGrid: false, graphShowAxes: false,
          graphBarRadius: 4, graphBarSpacing: 22, graphTextColor: MUTED_D, graphFontScale: 0.85,
          graphData: quarters.map((v, i) => ({ id: `q${i}`, label: `Q${(i % 4) + 1} ${i < 4 ? '24' : '25'}`, value: v, color: i === quarters.length - 1 ? BLUE : '#34343b' })),
          keyframes: { graphProgress: kf([1.5, 0, 'easeOutCubic'], [3.4, 100]) },
        }),
        animate(text({ name: 'Callout', text: 'Best quarter yet ↗', fontSize: 12, fontWeight: 600, fill: BLUE, x: 240, y: -76, loopBehavior: 'float', loopSpeed: 0.5, loopAmount: 40 }), D, ['slideUpIn', 3.7, 0.6])
      ),
      D,
      ['fadeIn', 1.2, 0.6]
    ),
    soundGroup(D, [
      ['Music Bed', 'ambientBed', 0, D, 30],
      ['KPIs In', 'whoosh', 0.5, 0.5, 40],
      ['Counting', 'typing', 0.9, 1.7, 25],
      ['Chart Grow', 'grow', 1.5, 0.6, 35],
      ['Callout', 'chime', 3.7, 0.9, 35],
    ])
  );
}

/* ==========================================================================
   5. Kinetic Brand Promo — three words, white on black, one accent
   ========================================================================== */
const PROMO_D = 6;
function kineticPromo(): Layer[] {
  const D = PROMO_D;
  const word = (p: LayerInit & { text: string }) =>
    text({ fontSize: 104, fontWeight: 700, fontFamily: 'Space Grotesk', letterSpacing: -4, fill: TEXT_D, x: 0, y: 0, ...p });

  return stack(
    group(
      { name: 'Progress Line', x: 400, y: 292, width: 520, height: 4, endTime: 4.1 },
      layer({ name: 'Track', shapeType: 'rect', width: 520, height: 2, x: 0, y: 0, fill: LINE_D, keyframes: { scaleX: kf([0, 0, 'expoOut'], [0.8, 1]), opacity: kf([3.8, 1], [4.1, 0]) } }),
      layer({ name: 'Tick', shapeType: 'rect', width: 520, height: 2, fill: ORANGE, keyframes: { scaleX: kf([0, 0, 'linear'], [3.9, 1]), x: kf([0, -260, 'linear'], [3.9, 0]), y: kf([0, 0]), opacity: kf([3.8, 1], [4.1, 0]) } })
    ),
    group(
      { name: 'Words', x: 400, y: 225, width: 600, height: 140, endTime: 4.1 },
      animate(word({ name: 'Build.', text: 'Build.', endTime: 1.4, textEffect: 'fadeUp', textStagger: 0.35, keyframes: { textProgress: kf([0, 0, 'linear'], [0.7, 100]) } }), D, ['floatOut', 1.05, 0.35]),
      animate(word({ name: 'Launch.', text: 'Launch.', startTime: 1.3, endTime: 2.7, echoEnabled: true, echoCount: 4, echoDelay: 0.03, echoFalloff: 0.45 }), D, ['slideFromRight', 1.3, 0.55], ['exitLeft', 2.32, 0.38]),
      animate(word({ name: 'Grow.', text: 'Grow.', startTime: 2.6, endTime: 4.0, fill: ORANGE, textEffect: 'tracking', keyframes: { textProgress: kf([2.6, 0, 'linear'], [3.3, 100]) } }), D, ['fadeOut', 3.65, 0.3])
    ),
    group(
      { name: 'Finale', x: 400, y: 225, width: 400, height: 120, startTime: 3.95 },
      text({ name: 'Headline', text: 'All with Nova.', fontSize: 52, fontWeight: 700, fontFamily: 'Space Grotesk', letterSpacing: -2, fill: TEXT_D, x: 0, y: -19, textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([3.95, 0, 'linear'], [4.7, 100]) } }),
      animate(text({ name: 'URL', text: 'nova.app', fontSize: 15, fontWeight: 500, fill: MUTED_D, x: 0, y: 33, startTime: 4.3 }), D, ['fadeIn', 4.4, 0.5]),
      animate(layer({ name: 'Underline', shapeType: 'rect', width: 64, height: 1.5, x: 0, y: 47, fill: ORANGE, startTime: 4.5 }), D, ['stretchIn', 4.6, 0.6])
    ),
    soundGroup(D, [
      ['Music Bed', 'ambientBed', 0, D, 35],
      ['Build Hit', 'impact', 0.05, 0.7, 45],
      ['Launch Whoosh', 'whoosh', 1.3, 0.5, 50],
      ['Exit', 'swish', 2.32, 0.3, 40],
      ['Grow Hit', 'impact', 2.6, 0.7, 45],
      ['Finale', 'shimmer', 3.95, 1.1, 45],
    ])
  );
}

/* ==========================================================================
   6. AI Product Film — 20s story with sound
      logo → dashboard camera → pull-back → new updates → AI chat → coverflow feature cards → star wipe → end card
   ========================================================================== */
const FILM_D = 20;
function aiProductFilm(): Layer[] {
  const D = FILM_D;

  /* ---- Scene 1: logo */
  const s1 = scene(
    { name: 'Scene 1 · Logo', startTime: 0, endTime: 4.4 },
    layer({
      name: 'Horizon Arc', shapeType: 'circle', width: 1500, height: 1500, fill: 'transparent', stroke: '#2c2c33', borderWidth: 1, borderStyle: 'solid',
      keyframes: { y: kf([0, 1140, 'expoOut'], [1.2, 1095]), opacity: kf([0, 0], [0.6, 1], [3.9, 1], [4.3, 0]) },
    }),
    layer({
      name: 'Brand Star', shapeType: 'star', sides: 4, width: 30, height: 30, borderRadius: 2, fill: TEXT_D, endTime: 4.3,
      keyframes: {
        x: kf([0, 334], [1.15, 334, 'expoInOut'], [1.75, 400]),
        y: kf([0, 225], [1.15, 225, 'expoInOut'], [1.75, 58]),
        scaleX: kf([0, 0, 'backOut'], [0.6, 1], [1.15, 1, 'expoInOut'], [1.75, 0.55], [3.9, 0.55, 'easeInCubic'], [4.25, 0]),
        scaleY: kf([0, 0, 'backOut'], [0.6, 1], [1.15, 1, 'expoInOut'], [1.75, 0.55], [3.9, 0.55, 'easeInCubic'], [4.25, 0]),
        rotation: kf([0, -90, 'expoOut'], [0.8, 0]),
      },
    }),
    animate(
      text({ name: 'Logo Word', text: 'Nova', fontSize: 46, fontWeight: 600, letterSpacing: -1.5, fill: TEXT_D, x: 410, endTime: 1.6, textEffect: 'tracking', keyframes: { textProgress: kf([0.15, 0, 'linear'], [0.95, 100]) } }),
      D, ['fadeOut', 1.1, 0.35]
    )
  );

  /* ---- Scene 2 + 3: dashboard, then camera pull-back */
  const title = animateGroup(
    group(
      { name: 'Title', x: 400, y: 86, width: 360, height: 70, startTime: 1.5, endTime: 4.3 },
      animate(layer({ name: 'Rule L', shapeType: 'rect', width: 110, height: 1, x: -78, y: -28, fill: LINE_D }), D, ['stretchIn', 1.6, 0.6]),
      animate(layer({ name: 'Rule R', shapeType: 'rect', width: 110, height: 1, x: 78, y: -28, fill: LINE_D }), D, ['stretchIn', 1.6, 0.6]),
      text({ name: 'Heading', text: 'Smart control', fontSize: 24, fontWeight: 600, letterSpacing: -0.6, fill: TEXT_D, x: 0, y: 2, textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([1.6, 0, 'linear'], [2.2, 100]) } }),
      animate(text({ name: 'Subheading', text: 'Your customized dashboard', fontSize: 13, fontWeight: 400, fill: MUTED_D, x: 0, y: 27 }), D, ['fadeIn', 1.85, 0.5])
    ),
    D,
    ['fadeOut', 3.9, 0.3]
  );

  const WL = -280; // window left edge (local to the camera)
  const chrome = group(
    { name: 'Window Chrome', x: 0, y: 0, width: 560, height: 290 },
    panel({ name: 'Window', width: 560, height: 290, x: 0, y: 75, borderRadius: 14 }),
    text({ name: 'Brand', text: '✦ Nova', fontSize: 11, fontWeight: 600, fill: TEXT_D, x: leftX('✦ Nova', WL + 18, 11), y: -52 }),
    layer({ name: 'Search Field', shapeType: 'rect', width: 170, height: 20, x: -88, y: -52, borderRadius: 10, fill: SUB }),
    text({ name: 'Search Hint', text: 'Search', fontSize: 10, fontWeight: 400, fill: '#5d5d66', x: leftX('Search', -162, 10), y: -52 }),
    ...[226, 244, 262].map((x, i) => layer({ name: `Button ${i + 1}`, shapeType: 'circle', width: 11, height: 11, x, y: -52, fill: SUB })),
    layer({ name: 'Top Divider', shapeType: 'rect', width: 560, height: 1, x: 0, y: -36, fill: LINE_D })
  );
  const sidebar = group(
    { name: 'Sidebar', x: 0, y: 0, width: 120, height: 255 },
    layer({ name: 'Divider', shapeType: 'rect', width: 1, height: 255, x: -160, y: 92, fill: LINE_D }),
    layer({ name: 'Highlight', shapeType: 'rect', width: 104, height: 22, x: -218, y: -14, borderRadius: 6, fill: SUB }),
    ...['Dashboard', 'Tasks', 'Calendar', 'Messages', 'Settings'].map((t, i) =>
      text({ name: t, text: t, fontSize: 10.5, fontWeight: i === 0 ? 600 : 400, fill: i === 0 ? TEXT_D : MUTED_D, x: leftX(t, WL + 22, 10.5), y: -14 + i * 24 })
    )
  );
  const greeting = group(
    { name: 'Greeting', x: 0, y: 0, width: 300, height: 80 },
    text({ name: 'Hello', text: 'Hello, Mark', fontSize: 17, fontWeight: 600, letterSpacing: -0.4, fill: TEXT_D, x: leftX('Hello, Mark', -140, 17, 0.55, 600), y: -10 }),
    text({
      name: 'Prompt', text: 'How can I help you today?', fontSize: 17, fontWeight: 600, letterSpacing: -0.4, fill: BLUE, x: leftX('How can I help you today?', -140, 17, 0.53, 600), y: 13, startTime: 2.2,
      textEffect: 'typewriter', keyframes: { textProgress: kf([2.25, 0, 'linear'], [3.05, 100]) },
    }),
    animateGroup(
      group(
        { name: 'Prompt Chips', x: 0, y: 0, width: 220, height: 22, startTime: 3.0, endTime: 5.0 },
        ...['Create', 'Analyze', 'Schedule'].flatMap((t, i) => {
          const w = t.length * 6.2 + 22;
          const x0 = -140 + [0, 62, 132][i] + w / 2;
          return [
            animate(layer({ name: `${t} Chip`, shapeType: 'pill', width: w, height: 22, x: x0, y: 42, fill: 'transparent', stroke: LINE_D, borderWidth: 1, borderStyle: 'solid' }), D, ['popIn', 3.05 + i * 0.08, 0.4]),
            animate(text({ name: `${t} Label`, text: t, fontSize: 10, fontWeight: 500, fill: MUTED_D, x: x0, y: 42 }), D, ['popIn', 3.05 + i * 0.08, 0.4]),
          ];
        })
      ),
      D,
      ['fadeOut', 4.85, 0.2]
    )
  );
  const page1 = animateGroup(
    group(
      { name: 'Page · Overview', x: 0, y: 0, width: 400, height: 120, endTime: 5.2 },
      panel({ name: 'Welcome Card', width: 176, height: 118, x: -52, y: 140, borderRadius: 10, fill: '#18181c' }),
      text({ name: 'Welcome Label', text: 'Welcome back', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: leftX('Welcome back', -126, 9.5, 0.56, 400), y: 96 }),
      text({ name: 'Welcome Name', text: 'Mark Smith', fontSize: 13, fontWeight: 600, fill: TEXT_D, x: leftX('Mark Smith', -126, 13, 0.55, 600), y: 114 }),
      ...[140, 156, 172].map((y, i) => layer({ name: `Line ${i + 1}`, shapeType: 'rect', width: [130, 104, 70][i], height: 6, x: -126 + [130, 104, 70][i] / 2, y, borderRadius: 3, fill: SUB })),
      panel({ name: 'Tasks Card', width: 128, height: 118, x: 106, y: 140, borderRadius: 10, fill: '#18181c' }),
      text({ name: 'Tasks Label', text: 'Task completion', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: 106, y: 96 }),
      layer({
        name: 'Tasks Ring', shapeType: 'bar', width: 66, height: 66, x: 106, y: 148, barShape: 'radial', barThickness: 4, barFillColor: BLUE, barTrackColor: SUB,
        barShowLabel: true, barLabelColor: TEXT_D, barFontSize: 12, keyframes: { barPercentage: kf([2.3, 0, 'easeInOutCubic'], [3.2, 80], [3.6, 80, 'easeInOutCubic'], [4.0, 90]) },
      }),
      panel({ name: 'Activity Card', width: 96, height: 118, x: 228, y: 140, borderRadius: 10, fill: '#18181c' }),
      text({ name: 'Activity Label', text: 'Activity', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: 228, y: 96 }),
      layer({
        name: 'Activity Bars', shapeType: 'graph', width: 76, height: 70, x: 228, y: 150, fill: 'transparent', graphType: 'column', graphShowCard: false,
        graphShowLabels: false, graphShowValues: false, graphShowGrid: false, graphShowAxes: false, graphBarRadius: 2, graphBarSpacing: 5,
        graphData: [30, 52, 41, 66, 80].map((v, i) => ({ id: `a${i}`, label: '', value: v, color: i === 4 ? BLUE : '#2e2e35' })),
        keyframes: { graphProgress: kf([2.4, 0, 'easeOutCubic'], [3.4, 100]) },
      })
    ),
    D,
    ['fadeOut', 4.95, 0.25]
  );
  const page2 = animateGroup(
    group(
      { name: 'Page · Analytics', x: 0, y: 0, width: 412, height: 118, startTime: 5.0 },
      panel({ name: 'Analytics Card', width: 412, height: 118, x: 67, y: 140, borderRadius: 10, fill: '#18181c' }),
      text({ name: 'Label', text: 'Analytics', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: leftX('Analytics', -126, 9.5, 0.56, 400), y: 96 }),
      text({ name: 'Stat', text: '1,024 documents', fontSize: 9.5, fontWeight: 600, fill: TEXT_D, x: leftX('1,024 documents', 168, 9.5, 0.56, 600), y: 96 }),
      layer({
        name: 'Chart', shapeType: 'graph', width: 380, height: 96, x: 67, y: 148, fill: 'transparent', graphType: 'column', graphShowCard: false,
        graphShowLabels: false, graphShowValues: false, graphShowGrid: false, graphShowAxes: false, graphBarRadius: 2, graphBarSpacing: 6,
        graphData: [22, 35, 28, 44, 38, 52, 47, 61, 56, 70, 64, 82].map((v, i) => ({ id: `b${i}`, label: '', value: v, color: i === 11 ? BLUE : '#2e2e35' })),
        keyframes: { graphProgress: kf([5.2, 0, 'easeOutCubic'], [6.0, 100]) },
      })
    ),
    D,
    ['fadeIn', 5.1, 0.35]
  );
  // Camera: one group carries the whole app — it rises, pulls back and pushes through
  const camera = animateGroup(
    group(
      {
        name: 'Dashboard Camera', x: 400, y: 225, width: 560, height: 290, startTime: 1.4, endTime: 6.75,
        keyframes: {
          scaleX: kf([4.2, 1, 'expoInOut'], [5.0, 0.6], [6.3, 0.6, 'easeInCubic'], [6.7, 1.6]),
          scaleY: kf([4.2, 1, 'expoInOut'], [5.0, 0.6], [6.3, 0.6, 'easeInCubic'], [6.7, 1.6]),
          opacity: kf([6.3, 1, 'easeInCubic'], [6.7, 0]),
        },
      },
      chrome,
      sidebar,
      greeting,
      page1,
      page2
    ),
    D,
    ['slideUpIn', 1.45, 1.0]
  );
  // y: slide-in keys, then drift up a little during the pull-back
  camera.layer.keyframes.y = [...(camera.layer.keyframes.y || []).filter((k) => k.time < 4.2), { time: 4.2, value: 225, easing: 'expoInOut' }, { time: 5.0, value: 205 }];

  const floatLoop = { loopBehavior: 'float' as const, loopSpeed: 0.35, loopAmount: 35 };
  const floating = group(
    { name: 'Floating UI', x: 0, y: 0, width: 10, height: 10, startTime: 2.5, endTime: 4.3 },
    animateGroup(
      group({ name: 'Calendar Chip', x: 132, y: 296, width: 96, height: 28, ...floatLoop }, panel({ name: 'Chip', width: 96, height: 28, borderRadius: 8 }), text({ name: 'Label', text: '▦  Calendar', fontSize: 10.5, fontWeight: 500, fill: TEXT_D, x: 0, y: 0 })),
      D, ['slideFromLeft', 2.55, 0.6], ['fadeOut', 3.95, 0.3]
    ),
    animateGroup(
      group({ name: 'Chat Chip', x: 118, y: 332, width: 76, height: 28, ...floatLoop, loopSpeed: 0.42 }, panel({ name: 'Chip', width: 76, height: 28, borderRadius: 8 }), text({ name: 'Label', text: '◌  Chat', fontSize: 10.5, fontWeight: 500, fill: TEXT_D, x: 0, y: 0 })),
      D, ['slideFromLeft', 2.7, 0.6], ['fadeOut', 3.95, 0.3]
    ),
    animateGroup(
      group(
        { name: 'Suggestion Card', x: 684, y: 236, width: 158, height: 74, ...floatLoop, loopSpeed: 0.3 },
        panel({ name: 'Card', width: 158, height: 74, borderRadius: 10 }),
        text({ name: 'Label', text: 'Suggestion', fontSize: 9, fontWeight: 500, fill: BLUE, x: leftX('Suggestion', -66, 9), y: -22 }),
        text({ name: 'Body', text: 'Analyze, customize and\nunderstand any query', fontSize: 10, fontWeight: 500, fill: TEXT_D, lineHeight: 1.4, textAlign: 'left', x: -12, y: 8 })
      ),
      D, ['slideFromRight', 2.85, 0.65], ['fadeOut', 3.95, 0.3]
    )
  );
  const pullContext = scene(
    { name: 'Pull-back Context', startTime: 4.2, endTime: 6.7 },
    animate(text({ name: 'Backdrop Wordmark', text: 'Nova', fontSize: 170, fontWeight: 700, letterSpacing: -8, fill: '#16161a', y: 92 }), D, ['slideUpIn', 4.3, 0.8], ['fadeOut', 6.25, 0.35]),
    ...[[92, 150], [92, 310], [708, 150], [708, 310]].map(([x, y], i) =>
      animate(panel({ name: `Tile ${i + 1}`, width: 150, height: 130, x, y, borderRadius: 12, opacity: 0.55 }), D, ['fadeIn', 4.5 + i * 0.08, 0.5], ['fadeOut', 6.2, 0.3])
    )
  );
  const s2 = scene({ name: 'Scene 2 · Smart Control', startTime: 1.4, endTime: 6.75 }, pullContext, title, camera, floating);

  /* ---- Scene 4: new updates */
  const T4 = 6.65;
  const upright = { loopBehavior: 'spin' as const, loopSpeed: 0.07, loopAmount: -100 }; // cancels the orbit's spin
  const orbit = group(
    { name: 'Orbit', x: 400, y: 225, width: 260, height: 260, loopBehavior: 'spin', loopSpeed: 0.07, loopAmount: 100 },
    ...['✎', '▥', '✦', '＋', '◔'].map((g, i) => {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      return animateGroup(
        group(
          { name: `Icon ${i + 1}`, x: Math.cos(a) * 126, y: Math.sin(a) * 126, width: 40, height: 40, ...upright },
          layer({ name: 'Bubble', shapeType: 'circle', width: 40, height: 40, x: 0, y: 0, fill: INK_2, stroke: LINE_D2, borderWidth: 1, borderStyle: 'solid' }),
          text({ name: 'Glyph', text: g, fontSize: 18, fontWeight: 500, fill: i === 2 ? BLUE : TEXT_D, x: 0, y: 0 })
        ),
        D,
        ['popIn', T4 + 0.35 + i * 0.09, 0.5],
        ['popOut', 8.6, 0.3]
      );
    })
  );
  const s4 = scene(
    { name: 'Scene 3 · New Updates', startTime: T4, endTime: 9.0 },
    ...[372, 252].map((w, i) =>
      animate(layer({ name: `Ring ${i + 1}`, shapeType: 'circle', width: w, height: w, fill: 'transparent', stroke: i === 0 ? '#1f1f25' : LINE_D, borderWidth: 1, borderStyle: 'solid' }), D, ['zoomIn', T4 + i * 0.08, 0.8], ['zoomOut', 8.65, 0.35])
    ),
    animateGroup(
      group(
        { name: 'Core', x: 400, y: 225, width: 150, height: 150 },
        layer({ name: 'Disc', shapeType: 'circle', width: 150, height: 150, x: 0, y: 0, fill: INK_2, stroke: LINE_D2, borderWidth: 1, borderStyle: 'solid' }),
        text({ name: 'Title', text: 'New\nupdates', fontSize: 30, fontWeight: 700, letterSpacing: -1, lineHeight: 1.0, fill: TEXT_D, x: 0, y: 0, textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([T4 + 0.25, 0, 'linear'], [T4 + 0.9, 100]) } })
      ),
      D,
      ['popIn', T4 + 0.1, 0.6],
      ['popOut', 8.65, 0.35]
    ),
    orbit
  );

  /* ---- Scene 5: AI chat */
  const question = 'How can Nova help my team?';
  const qGroup = group(
    { name: 'Question', x: 400, y: 205, width: 300, height: 40, keyframes: { y: kf([10.35, 205, 'expoInOut'], [10.95, 128]), x: kf([10.35, 400, 'expoInOut'], [10.95, 392]) } },
    animate(panel({ name: 'Field', width: 300, height: 40, borderRadius: 12 }), D, ['slideUpIn', 9.05, 0.6]),
    animate(text({ name: 'Author', text: 'Mark Smith', fontSize: 10, fontWeight: 500, fill: MUTED_D, x: leftX('Mark Smith', -146, 10), y: -32 }), D, ['fadeIn', 9.2, 0.4]),
    text({ name: 'Text', text: question, fontSize: 13, fontWeight: 500, fill: TEXT_D, x: leftX(question, -136, 13, 0.52), y: 0, startTime: 9.25, textEffect: 'typewriter', keyframes: { textProgress: kf([9.3, 0, 'linear'], [10.25, 100]) } }),
    animateGroup(
      group(
        { name: 'Avatar', x: -176, y: 0, width: 30, height: 30, startTime: 10.3 },
        layer({ name: 'Circle', shapeType: 'circle', width: 30, height: 30, x: 0, y: 0, fill: SUB, stroke: LINE_D2, borderWidth: 1, borderStyle: 'solid' }),
        text({ name: 'Initial', text: 'M', fontSize: 12, fontWeight: 600, fill: TEXT_D, x: 0, y: 0 })
      ),
      D,
      ['popIn', 10.4, 0.45]
    )
  );
  const ai = animateGroup(
    group(
      { name: 'Nova AI', x: 566, y: 186, width: 90, height: 40, startTime: 10.85 },
      layer({ name: 'Avatar', shapeType: 'circle', width: 32, height: 32, x: 0, y: 0, fill: BLUE }),
      text({ name: 'Glyph', text: '✦', fontSize: 14, fontWeight: 600, fill: '#ffffff', x: 0, y: 0 }),
      animate(text({ name: 'Label', text: 'Nova AI', fontSize: 10, fontWeight: 500, fill: MUTED_D, x: -46, y: -14 }), D, ['fadeIn', 11.0, 0.4]),
      ...[0, 1, 2].map((i) => layer({ name: `Typing Dot ${i + 1}`, shapeType: 'circle', width: 6, height: 6, x: -46 + i * 11, y: 6, fill: MUTED_D, startTime: 11.0 + i * 0.12, endTime: 11.9, loopBehavior: 'bounce', loopSpeed: 2.2, loopAmount: 22 }))
    ),
    D,
    ['popIn', 10.9, 0.5]
  );
  const bullets = ['Understands natural language, even unclear asks', 'Real-time answers to your team’s questions', 'Organizes projects for you, automatically'];
  const answer = group(
    { name: 'Answer', x: 418, y: 270, width: 336, height: 118, startTime: 11.85, keyframes: { scaleY: kf([11.9, 0.15, 'expoOut'], [12.45, 1]), opacity: kf([11.9, 0], [12.1, 1]) } },
    panel({ name: 'Card', width: 336, height: 118, borderRadius: 12 }),
    ...bullets.flatMap((b, i) => {
      const y = -32 + i * 30;
      const t0 = 12.1 + i * 0.15;
      return [
        animate(layer({ name: `Bullet ${i + 1}`, shapeType: 'circle', width: 5, height: 5, x: -146, y, fill: BLUE }), D, ['fadeIn', t0, 0.3]),
        text({ name: `Line ${i + 1}`, text: b, fontSize: 11, fontWeight: 400, fill: i === 0 ? TEXT_D : '#c9c9cf', x: leftX(b, -134, 11, 0.5, 400), y, textEffect: 'fadeUp', textStagger: 0.3, keyframes: { textProgress: kf([t0, 0, 'linear'], [t0 + 0.5, 100]) } }),
      ];
    })
  );
  const s5 = animateGroup(
    scene(
      { name: 'Scene 4 · AI Chat', startTime: 9.0, endTime: 13.45 },
      ...[232, 568].map((x, i) => animate(layer({ name: `Grid V${i + 1}`, shapeType: 'rect', width: 1, height: 450, x, fill: '#17171b' }), D, ['fadeIn', 9.0, 0.6])),
      ...[144, 352].map((y, i) => animate(layer({ name: `Grid H${i + 1}`, shapeType: 'rect', width: 800, height: 1, y, fill: '#17171b' }), D, ['fadeIn', 9.0, 0.6])),
      qGroup,
      ai,
      answer
    ),
    D,
    ['fadeOut', 13.15, 0.3]
  );

  /* ---- Scene 6: feature carousel — one Card layer (Coverflow) whose cards show hidden feature groups */
  const features: [string, string][] = [['✎', 'Write'], ['▥', 'Analyze'], ['✓', 'Automate'], ['✦', 'Ask AI'], ['⌘', 'Shortcuts']];
  const featureGroups = features.map(([g, label], i) =>
    group(
      { name: `Feature · ${label}`, x: 400, y: 225, width: 140, height: 176, visible: false },
      layer({ name: 'Icon Ring', shapeType: 'circle', width: 46, height: 46, x: 0, y: -36, fill: SUB, stroke: LINE_D2, borderWidth: 1, borderStyle: 'solid' }),
      text({ name: 'Glyph', text: g, fontSize: 18, fontWeight: 500, fill: i === 3 ? BLUE : TEXT_D, x: 0, y: -36 }),
      text({ name: 'Title', text: label, fontSize: 13, fontWeight: 600, fill: TEXT_D, x: 0, y: 18 }),
      layer({ name: 'Line A', shapeType: 'rect', width: 96, height: 5, x: 0, y: 44, borderRadius: 2.5, fill: SUB }),
      layer({ name: 'Line B', shapeType: 'rect', width: 64, height: 5, x: 0, y: 58, borderRadius: 2.5, fill: SUB })
    )
  );
  const deck = animate(
    cardDeck({
      name: 'Feature Carousel', x: 400, y: 228, width: 140, height: 176, sources: featureGroups.map((g) => g.layer.id),
      cardAnimType: 'coverflow', cardSideTilt: 32, cardSideOpacity: 0.6, cardSideScale: 0.88, cardScrollGap: 22, cardVisibleRange: 2.5,
      keyframes: { cardFocus: kf([13.45, 2, 'easeInOutCubic'], [13.95, 2, 'easeInOutCubic'], [14.45, 3, 'easeInOutCubic'], [14.85, 3, 'easeInOutCubic'], [15.35, 4]) },
    }),
    D,
    ['zoomIn', 13.45, 0.6]
  );
  const s6 = scene({ name: 'Scene 5 · Feature Carousel', startTime: 13.4, endTime: 15.95 }, ...featureGroups, deck);

  /* ---- Scene 7: star wipe → end card */
  const s7 = scene(
    { name: 'Scene 6 · End Card', startTime: 15.4, endTime: D },
    animate(
      layer({ name: 'End Horizon', shapeType: 'circle', width: 1500, height: 1500, fill: 'transparent', stroke: BLUE, borderWidth: 1, borderStyle: 'solid', startTime: 16.5, opacity: 0.55, keyframes: { y: kf([16.6, 1190, 'expoOut'], [17.6, 1118]) } }),
      D, ['fadeIn', 16.6, 0.8]
    ),
    group(
      { name: 'End Lockup', x: 392, y: 228, width: 200, height: 90, startTime: 16.5 },
      text({ name: 'Wordmark', text: 'Nova', fontSize: 46, fontWeight: 600, letterSpacing: -1.5, fill: TEXT_D, x: 18, y: -23, textEffect: 'tracking', keyframes: { textProgress: kf([16.55, 0, 'linear'], [17.35, 100]) } }),
      text({ name: 'Tagline', text: 'Discover Nova today', fontSize: 14, fontWeight: 400, fill: MUTED_D, x: 0, y: 24, startTime: 17.0, textEffect: 'fadeUp', textStagger: 0.5, keyframes: { textProgress: kf([17.05, 0, 'linear'], [17.8, 100]) } })
    ),
    layer({
      name: 'Star Wipe', shapeType: 'star', sides: 4, width: 40, height: 40, borderRadius: 3, fill: TEXT_D,
      keyframes: {
        scaleX: kf([15.45, 0, 'easeInCubic'], [15.95, 26, 'expoOut'], [16.55, 0.75]),
        scaleY: kf([15.45, 0, 'easeInCubic'], [15.95, 26, 'expoOut'], [16.55, 0.75]),
        rotation: kf([15.45, -45, 'easeInCubic'], [15.95, 0, 'expoOut'], [16.55, 90]),
        x: kf([15.45, 400], [16.15, 400, 'expoInOut'], [16.75, 334]),
        y: kf([15.45, 225], [16.15, 225, 'expoInOut'], [16.75, 207]),
      },
    })
  );

  return stack(
    s1,
    s2,
    s4,
    s5,
    s6,
    s7,
    soundGroup(D, [
      ['Music Bed', 'ambientBed', 0, D, 42],
      ['Logo Shimmer', 'shimmer', 0.15, 1.1, 55],
      ['Logo Lift', 'swish', 1.15, 0.3, 45],
      ['Dashboard Rise', 'whoosh', 1.4, 0.5, 55],
      ['Prompt Typing', 'typing', 2.25, 0.8, 40],
      ['Chip Pop 1', 'pop', 2.55, 0.1, 45],
      ['Chip Pop 2', 'pop', 2.7, 0.1, 40],
      ['Suggestion In', 'swish', 2.85, 0.25, 40],
      ['Ring Tick', 'click', 3.6, 0.1, 45],
      ['Pull Back', 'whoosh', 4.2, 0.5, 55],
      ['Page Switch', 'click', 4.95, 0.1, 50],
      ['Push Through', 'riser', 5.3, 1.4, 45],
      ['Updates Hit', 'impact', 6.65, 0.7, 55],
      ['Updates Chime', 'chime', 7.05, 0.9, 40],
      ['Updates Out', 'whoosh', 8.6, 0.5, 45],
      ['Question Typing', 'typing', 9.3, 0.95, 42],
      ['Send', 'swish', 10.35, 0.25, 50],
      ['AI Appears', 'pop', 10.9, 0.1, 50],
      ['Answer Chime', 'chime', 11.9, 0.9, 40],
      ['Carousel In', 'whoosh', 13.4, 0.5, 45],
      ['Carousel Step', 'swish', 13.95, 0.25, 40],
      ['Carousel Step 2', 'swish', 14.85, 0.25, 40],
      ['Wipe Riser', 'riser', 14.55, 1.4, 50],
      ['Star Impact', 'impact', 15.95, 0.7, 60],
      ['End Shimmer', 'shimmer', 16.55, 1.1, 55],
    ])
  );
}

/* ==========================================================================
   7. Glassmorphic SaaS — 16s fintech story in frosted glass
      orbs → logo → balance app → live transactions (vertical card scroll) →
      notification deck (stack shift) → sign-off
   ========================================================================== */
const GLASS_D = 16;
const GLASS = 'rgba(255,255,255,0.08)';
const GLASS_EDGE = 'rgba(255,255,255,0.22)';
const G_TEXT = '#ffffff';
const G_MUTED = 'rgba(255,255,255,0.62)';
const MINT = '#7cf5c8';

/** Frosted glass panel: translucent white fill + hairline white edge */
function glass(p: LayerInit): Layer {
  return layer({ shapeType: 'rect', fill: GLASS, stroke: GLASS_EDGE, borderWidth: 1, borderStyle: 'solid', borderRadius: 22, x: 0, y: 0, ...p });
}

function glassmorphicSaas(): Layer[] {
  const D = GLASS_D;

  /* ---- Ambient orbs (blurred colour behind the glass) */
  const orbs = group(
    { name: 'Ambient Orbs', x: 400, y: 225, width: 800, height: 450, keyframes: { scaleX: kf([12.6, 1, 'expoInOut'], [13.6, 0.7]), scaleY: kf([12.6, 1, 'expoInOut'], [13.6, 0.7]) } },
    animate(layer({ name: 'Orb · Violet', shapeType: 'circle', width: 320, height: 320, x: -190, y: -70, fill: '#7c5cff', opacity: 0.55, filters: [fx({ type: 'blur', blurRadius: 70 })], loopBehavior: 'orbit', loopSpeed: 0.06, loopAmount: 160 }), D, ['fadeIn', 0, 1.2]),
    animate(layer({ name: 'Orb · Teal', shapeType: 'circle', width: 280, height: 280, x: 200, y: 90, fill: '#1fd1b2', opacity: 0.45, filters: [fx({ type: 'blur', blurRadius: 70 })], loopBehavior: 'orbit', loopSpeed: 0.05, loopAmount: -150 }), D, ['fadeIn', 0.2, 1.2]),
    animate(layer({ name: 'Orb · Rose', shapeType: 'circle', width: 200, height: 200, x: 60, y: -150, fill: '#ff6fae', opacity: 0.35, filters: [fx({ type: 'blur', blurRadius: 60 })], loopBehavior: 'float', loopSpeed: 0.12, loopAmount: 250 }), D, ['fadeIn', 0.4, 1.2])
  );

  /* ---- Scene 1: logo */
  const logoPill = (name: string) =>
    group(
      { name, x: 0, y: 0, width: 150, height: 52 },
      glass({ name: 'Pill', shapeType: 'pill', width: 150, height: 52 }),
      text({ name: 'Mark', text: '◎', fontSize: 22, fontWeight: 400, fill: MINT, x: -40, y: 0, loopBehavior: 'spin', loopSpeed: 0.25 }),
      text({ name: 'Wordmark', text: 'Flow', fontSize: 24, fontWeight: 700, letterSpacing: -0.8, fill: G_TEXT, x: 14, y: 0 })
    );
  const s1 = animateGroup(
    group(
      { name: 'Scene 1 · Logo', x: 400, y: 225, width: 260, height: 120, startTime: 0, endTime: 2.6 },
      animateGroup(localize(logoPill('Logo Pill'), 0, 14) as GroupBlock, D, ['popIn', 0.5, 0.7]),
      text({ name: 'Tagline', text: 'Money, in motion.', fontSize: 15, fontWeight: 500, fill: G_MUTED, x: 0, y: 40, startTime: 0.9, textEffect: 'fadeUp', textStagger: 0.5, keyframes: { textProgress: kf([0.95, 0, 'linear'], [1.7, 100]) } })
    ),
    D,
    ['zoomOut', 2.2, 0.4]
  );

  /* ---- Scene 2: balance app → transactions */
  const PH_W = 230;
  const PH_H = 360;
  const transactions: [string, string, string, string][] = [
    ['S', 'Spotify', 'Subscription', '-$11.99'],
    ['A', 'Acme Inc', 'Salary', '+$4,200.00'],
    ['U', 'Uber', 'Ride', '-$18.40'],
    ['L', 'Lena M.', 'Split dinner', '+$36.00'],
    ['N', 'Netflix', 'Subscription', '-$15.49'],
  ];
  const txGroups = transactions.map(([initial, name, sub, amount]) =>
    group(
      { name: `Tx · ${name}`, x: 400, y: 225, width: 200, height: 52, visible: false },
      layer({ name: 'Avatar', shapeType: 'circle', width: 30, height: 30, x: -78, y: 0, fill: 'rgba(255,255,255,0.14)' }),
      text({ name: 'Initial', text: initial, fontSize: 12, fontWeight: 700, fill: G_TEXT, x: -78, y: 0 }),
      text({ name: 'Name', text: name, fontSize: 12, fontWeight: 600, fill: G_TEXT, x: leftX(name, -54, 12, 0.56, 600), y: -8 }),
      text({ name: 'Detail', text: sub, fontSize: 10, fontWeight: 400, fill: G_MUTED, x: leftX(sub, -54, 10, 0.56, 400), y: 9 }),
      text({ name: 'Amount', text: amount, fontSize: 12, fontWeight: 700, fill: amount.startsWith('+') ? MINT : G_TEXT, x: 92 - (leftX(amount, 0, 12, 0.56, 700)), y: 0 })
    )
  );
  const phone = animateGroup(
    group(
      { name: 'Phone', x: 400, y: 236, width: PH_W, height: PH_H, startTime: 2.0, endTime: 9.9, loopBehavior: 'float', loopSpeed: 0.2, loopAmount: 40 },
      glass({ name: 'Body', width: PH_W, height: PH_H, borderRadius: 34 }),
      layer({ name: 'Notch', shapeType: 'pill', width: 60, height: 8, x: 0, y: -164, fill: 'rgba(255,255,255,0.18)' }),
      animateGroup(
        group(
          { name: 'Balance View', x: 0, y: 0, width: PH_W, height: PH_H, endTime: 6.3 },
          animate(text({ name: 'Label', text: 'Total balance', fontSize: 11, fontWeight: 500, fill: G_MUTED, x: 0, y: -120 }), D, ['fadeIn', 2.6]),
          text({
            name: 'Balance', text: '', fontSize: 30, fontWeight: 700, letterSpacing: -1, fill: G_TEXT, x: 0, y: -92,
            textEffect: 'counter', counterFrom: 18000, counterTo: 24860.5, counterDecimals: 2, counterPrefix: '$', counterSeparator: true,
            keyframes: { textProgress: kf([2.6, 0, 'linear'], [4.2, 100]) },
          }),
          animate(text({ name: 'Delta', text: '▲ 4.2% this month', fontSize: 10.5, fontWeight: 600, fill: MINT, x: 0, y: -66 }), D, ['popIn', 4.0, 0.5]),
          layer({
            name: 'Spark Chart', shapeType: 'graph', width: 190, height: 90, x: 0, y: -2, fill: 'transparent', graphType: 'area', graphShowCard: false, graphShowLabels: false,
            graphShowValues: false, graphShowGrid: false, graphShowAxes: false, graphShowDots: false, graphLineWidth: 2.5, graphLineCurvature: 'smooth',
            graphData: [18, 22, 20, 27, 25, 31, 34].map((v, i) => ({ id: `s${i}`, label: '', value: v, color: MINT })),
            keyframes: { graphProgress: kf([2.8, 0, 'easeInOutCubic'], [4.4, 100]) },
          }),
          ...['Send', 'Request'].map((t, i) =>
            animateGroup(
              group(
                { name: `${t} Button`, x: i === 0 ? -50 : 50, y: 86, width: 88, height: 36 },
                glass({ name: 'Button', shapeType: 'pill', width: 88, height: 36, fill: i === 0 ? MINT : GLASS, stroke: i === 0 ? 'transparent' : GLASS_EDGE }),
                text({ name: 'Label', text: t, fontSize: 12, fontWeight: 600, fill: i === 0 ? '#0b0d1a' : G_TEXT, x: 0, y: 0 })
              ),
              D,
              ['popIn', 3.4 + i * 0.1, 0.5]
            )
          )
        ),
        D,
        ['fadeOut', 6.0, 0.3]
      ),
      // Transactions view: a vertical-scroll Card layer driven by Focus Card keyframes
      animateGroup(
        group(
          { name: 'Transactions View', x: 0, y: 0, width: PH_W, height: PH_H, startTime: 6.1 },
          text({ name: 'Heading', text: 'Activity', fontSize: 16, fontWeight: 700, fill: G_TEXT, x: leftX('Activity', -92, 16, 0.56, 700), y: -132 }),
          cardDeck({
            name: 'Transaction List', x: 0, y: 6, width: 200, height: 52, sources: txGroups.map((g) => g.layer.id),
            color: 'rgba(255,255,255,0.10)', border: 'rgba(255,255,255,0.18)', cardShadow: false, cardBorderRadius: 16,
            cardAnimType: 'scrollVertical', cardScrollGap: 8, cardSideOpacity: 0.55, cardSideScale: 0.94, cardVisibleRange: 2.5,
            keyframes: { cardFocus: kf([6.2, 1, 'easeInOutCubic'], [6.9, 2, 'easeInOutCubic'], [7.5, 2, 'easeInOutCubic'], [8.1, 3, 'easeInOutCubic'], [8.7, 3, 'easeInOutCubic'], [9.3, 4]) },
          })
        ),
        D,
        ['fadeIn', 6.15, 0.4]
      )
    ),
    D,
    ['slideUpIn', 2.0, 0.9],
    ['zoomOut', 9.55, 0.35]
  );
  const widgets = group(
    { name: 'Side Widgets', x: 0, y: 0, width: 10, height: 10, startTime: 3.6, endTime: 6.4 },
    animateGroup(
      group(
        { name: 'Savings Goal', x: 160, y: 200, width: 150, height: 150, loopBehavior: 'float', loopSpeed: 0.3, loopAmount: 55 },
        glass({ name: 'Card', width: 150, height: 150 }),
        layer({ name: 'Goal Ring', shapeType: 'bar', width: 80, height: 80, x: 0, y: -10, barShape: 'radial', barThickness: 6, barFillColor: MINT, barTrackColor: 'rgba(255,255,255,0.12)', barShowLabel: true, barLabelColor: G_TEXT, barFontSize: 15, keyframes: { barPercentage: kf([3.8, 0, 'easeInOutCubic'], [5.0, 72]) } }),
        text({ name: 'Label', text: 'Savings goal', fontSize: 11, fontWeight: 500, fill: G_MUTED, x: 0, y: 50 })
      ),
      D,
      ['slideFromLeft', 3.6, 0.7],
      ['exitLeft', 6.0, 0.4]
    ),
    animateGroup(
      group(
        { name: 'Card Widget', x: 642, y: 262, width: 170, height: 104, loopBehavior: 'float', loopSpeed: 0.26, loopAmount: 50 },
        glass({ name: 'Card', width: 170, height: 104, borderRadius: 18 }),
        text({ name: 'Brand', text: 'Flow Card', fontSize: 11, fontWeight: 600, fill: G_TEXT, x: leftX('Flow Card', -68, 11, 0.56, 600), y: -30 }),
        text({ name: 'Number', text: '•••• 4821', fontSize: 14, fontWeight: 600, letterSpacing: 1.5, fill: G_TEXT, x: leftX('•••• 4821', -68, 14, 0.62, 600) + 6, y: 4 }),
        text({ name: 'Expiry', text: '08 / 29', fontSize: 10, fontWeight: 500, fill: G_MUTED, x: leftX('08 / 29', -68, 10), y: 30 }),
        layer({ name: 'Chip', shapeType: 'rect', width: 26, height: 20, x: 58, y: -28, borderRadius: 5, fill: 'rgba(255,255,255,0.22)', filters: [fx({ type: 'shine', shineColor: 'rgba(255,255,255,0.9)', shineWidth: 20, shineAngle: 20, shineInterval: 2.2 })] })
      ),
      D,
      ['slideFromRight', 3.75, 0.7],
      ['exitRight', 6.0, 0.4]
    )
  );
  const txCaption = animateGroup(
    group(
      { name: 'Activity Caption', x: 150, y: 225, width: 220, height: 80, startTime: 6.2, endTime: 9.9 },
      text({ name: 'Heading', text: 'Every payment,\nlive.', fontSize: 26, fontWeight: 700, letterSpacing: -0.8, lineHeight: 1.1, fill: G_TEXT, x: 0, y: -12, textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([6.3, 0, 'linear'], [7.1, 100]) } }),
      animate(text({ name: 'Body', text: 'Track spending as it happens.', fontSize: 11.5, fontWeight: 400, fill: G_MUTED, x: 0, y: 34 }), D, ['fadeIn', 6.9])
    ),
    D,
    ['fadeOut', 9.4, 0.4]
  );
  const s2 = scene({ name: 'Scene 2 · App', startTime: 2.0, endTime: 9.9 }, ...txGroups, widgets, phone, txCaption);

  /* ---- Scene 3: notification deck (Stack Shift card motion) */
  const notes: [string, string, string][] = [
    ['＄', 'Payment received', '+$120.00 from Lena'],
    ['◎', 'Goal reached', 'Japan trip fund · 100%'],
    ['⚡', 'Bill paid', 'Electricity · $64.20'],
    ['★', 'Cashback', '+$8.40 this week'],
  ];
  const noteGroups = notes.map(([icon, title, body], i) =>
    group(
      { name: `Note · ${title}`, x: 400, y: 225, width: 260, height: 70, visible: false },
      layer({ name: 'Icon Disc', shapeType: 'circle', width: 36, height: 36, x: -98, y: 0, fill: i === 0 ? MINT : 'rgba(255,255,255,0.16)' }),
      text({ name: 'Icon', text: icon, fontSize: 15, fontWeight: 600, fill: i === 0 ? '#0b0d1a' : G_TEXT, x: -98, y: 0 }),
      text({ name: 'Title', text: title, fontSize: 13, fontWeight: 600, fill: G_TEXT, x: leftX(title, -70, 13, 0.56, 600), y: -9 }),
      text({ name: 'Body', text: body, fontSize: 11, fontWeight: 400, fill: G_MUTED, x: leftX(body, -70, 11, 0.56, 400), y: 10 })
    )
  );
  const s3 = animateGroup(
    scene(
      { name: 'Scene 3 · Notifications', startTime: 9.6, endTime: 12.9 },
      ...noteGroups,
      text({ name: 'Heading', text: 'Stay in the loop', fontSize: 24, fontWeight: 700, letterSpacing: -0.8, fill: G_TEXT, y: 112, textEffect: 'fadeUp', keyframes: { textProgress: kf([9.7, 0, 'linear'], [10.4, 100]) } }),
      animate(
        cardDeck({
          name: 'Notification Deck', x: 400, y: 262, width: 260, height: 70, sources: noteGroups.map((g) => g.layer.id),
          // Solid "dark glass" so stacked cards don't show the text of the cards behind them
          color: '#1c1f36', border: 'rgba(255,255,255,0.22)', cardShadow: true, cardBorderRadius: 18,
          cardAnimType: 'stackShift', cardSpread: 22,
          keyframes: { cardProgress: kf([10.2, 0, 'linear'], [12.6, 75]) },
        }),
        D,
        ['slideUpIn', 9.7, 0.6]
      )
    ),
    D,
    ['fadeOut', 12.55, 0.35]
  );

  /* ---- Scene 4: sign-off */
  const s4 = scene(
    { name: 'Scene 4 · Sign-off', startTime: 12.8, endTime: D },
    animateGroup(localize(logoPill('End Pill'), -400, -200) as GroupBlock, D, ['elasticIn', 12.9, 1.0]),
    text({ name: 'Headline', text: 'Your money, beautifully simple.', fontSize: 20, fontWeight: 600, letterSpacing: -0.5, fill: G_TEXT, y: 254, startTime: 13.3, textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([13.35, 0, 'linear'], [14.2, 100]) } }),
    animate(text({ name: 'URL', text: 'flow.money', fontSize: 13, fontWeight: 500, fill: MINT, y: 286, startTime: 14.0 }), D, ['fadeIn', 14.1, 0.5])
  );

  return stack(
    orbs,
    s1,
    s2,
    s3,
    s4,
    soundGroup(D, [
      ['Music Bed', 'ambientBed', 0, D, 40],
      ['Logo', 'shimmer', 0.5, 1.1, 50],
      ['Phone Rise', 'whoosh', 2.0, 0.5, 50],
      ['Logo Out', 'swish', 2.2, 0.3, 40],
      ['Balance Count', 'typing', 2.6, 1.6, 22],
      ['Buttons', 'pop', 3.4, 0.1, 40],
      ['Widgets In', 'swish', 3.6, 0.3, 40],
      ['Widgets Out', 'whoosh', 6.0, 0.5, 40],
      ['Scroll 1', 'click', 6.9, 0.1, 40],
      ['Scroll 2', 'click', 8.1, 0.1, 40],
      ['Scroll 3', 'click', 9.3, 0.1, 40],
      ['Phone Out', 'whoosh', 9.55, 0.5, 45],
      ['Note 1', 'chime', 10.2, 0.9, 30],
      ['Note 2', 'pop', 11.0, 0.1, 35],
      ['Riser', 'riser', 11.5, 1.4, 40],
      ['Note 3', 'pop', 11.8, 0.1, 35],
      ['End Hit', 'impact', 12.9, 0.7, 50],
      ['End Shimmer', 'shimmer', 13.3, 1.1, 45],
    ])
  );
}

export const TEMPLATES: MotionTemplate[] = [
  {
    id: 'nova-ai-product-film',
    name: 'AI Product Film',
    description:
      '20s story with sound: logo, a dashboard "camera" group with nested page groups, pull-back, new-updates orbit, AI chat, a Coverflow card carousel showing feature groups, star wipe and end card.',
    badge: 'Story',
    duration: FILM_D,
    canvasBg: INK,
    version: 2,
    createLayers: aiProductFilm,
  },
  {
    id: 'nova-glassmorphic-saas',
    name: 'Glassmorphic SaaS',
    description:
      '16s fintech story in frosted glass: blurred colour orbs, a floating balance app, live transactions in a vertical card scroll, a stack-shift notification deck and a sign-off.',
    badge: 'Glass',
    duration: GLASS_D,
    canvasBg: '#0b0d1a',
    version: 2,
    createLayers: glassmorphicSaas,
  },
  {
    id: 'nova-saas-launch',
    name: 'SaaS Product Launch',
    description: 'Calm hero: staged headline, a floating dashboard group with counter, line chart and goal bar, a notification toast and a cursor clicking the CTA.',
    badge: 'Flagship',
    duration: SAAS_D,
    canvasBg: INK,
    version: 3,
    createLayers: saasLaunch,
  },
  {
    id: 'nova-logo-reveal',
    name: 'Logo Reveal',
    description: 'Hairline circle, solid logo-mark group, a wordmark that tracks in and a breathing accent dot — on warm paper.',
    badge: 'Brand',
    duration: LOGO_D,
    canvasBg: PAPER,
    version: 3,
    createLayers: logoReveal,
  },
  {
    id: 'nova-micro-interactions',
    name: 'UI Micro-Interactions',
    description: 'Three grouped UI tiles: a tapped toggle, a heartbeat like with a counting total, and an upload that resolves to a check.',
    badge: 'Mini',
    duration: MICRO_D,
    canvasBg: PAPER,
    version: 3,
    createLayers: microInteractions,
  },
  {
    id: 'nova-data-story',
    name: 'Data Story & KPIs',
    description: 'Three counting KPI groups and an eight-quarter column chart with a single highlighted bar.',
    badge: 'Data',
    duration: DATA_D,
    canvasBg: INK,
    version: 3,
    createLayers: dataStory,
  },
  {
    id: 'nova-kinetic-promo',
    name: 'Kinetic Brand Promo',
    description: 'Three words in sequence — rise, slide with a motion trail, track in — then a clean sign-off, with sound.',
    badge: 'Social',
    duration: PROMO_D,
    canvasBg: INK,
    version: 3,
    createLayers: kineticPromo,
  },
];
