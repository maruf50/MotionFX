import { EasingType, Keyframe, Layer, MotionTemplate } from '@/types/motion';
import { uid } from '../keyframes/evaluator';
import { MOTION_PRESETS, applyPresetToLayer } from '../presets/motionPresets';

/* ==========================================================================
   Template authoring helpers
   All templates are authored on the 800 × 450 design canvas; the engine scales
   them to the active resolution when they are opened.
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

/** Applies a motion preset (from the Quick Animate library) at an absolute time. */
function withPreset(l: Layer, presetId: string, start: number, compDuration: number, duration?: number): Layer {
  const preset = MOTION_PRESETS.find((p) => p.id === presetId);
  if (!preset) return l;
  return applyPresetToLayer(l, preset, {
    start,
    duration: duration ?? preset.defaultDuration,
    compDuration,
  });
}

/** Chains several presets: animate(layer, D, ['popIn', 0.4], ['fadeOut', 4.2, 0.5]) */
function animate(l: Layer, compDuration: number, ...steps: [presetId: string, start: number, duration?: number][]): Layer {
  return steps.reduce((acc, [id, start, dur]) => withPreset(acc, id, start, compDuration, dur), l);
}

/** Layers are authored back-to-front for readability; the stack wants front-first. */
const stack = (...layers: Layer[]): Layer[] => layers.reverse();

/* ==========================================================================
   Minimal design tokens — flat colours, one accent per piece, hairline strokes
   ========================================================================== */
const INK = '#0c0c0e'; // dark canvas
const INK_2 = '#141417'; // dark surface
const LINE_D = '#25252b'; // hairline on dark
const PAPER = '#f3f2ef'; // light canvas
const CARD_L = '#ffffff'; // light surface
const LINE_L = '#e4e2dd'; // hairline on light
const TEXT_D = '#f4f4f5';
const MUTED_D = '#8b8b94';
const TEXT_L = '#111111';
const MUTED_L = '#6f6f6f';
const BLUE = '#3b6cff';
const ORANGE = '#ff5a1f';

/** Flat panel with a 1px hairline border */
function panel(p: LayerInit & { dark?: boolean }): Layer {
  const { dark = true, ...rest } = p;
  return layer({
    shapeType: 'rect',
    fill: dark ? INK_2 : CARD_L,
    stroke: dark ? LINE_D : LINE_L,
    borderWidth: 1,
    borderStyle: 'solid',
    borderRadius: 16,
    ...rest,
  });
}

/* ==========================================================================
   1. SaaS Product Launch — calm hero, quiet dashboard, one decisive click
   ========================================================================== */
const SAAS_D = 8;
function saasLaunch(): Layer[] {
  const D = SAAS_D;
  const LX = 220; // left column centre

  return stack(
    // ---- Copy
    animate(
      layer({
        name: 'Badge Outline', shapeType: 'pill', width: 176, height: 28, x: LX, y: 108,
        fill: 'transparent', stroke: LINE_D, borderWidth: 1, borderStyle: 'solid',
      }),
      D, ['fadeIn', 0.1, 0.5]
    ),
    animate(
      text({ name: 'Badge Text', text: 'Nova 2.0 — now available', fontSize: 11.5, fontWeight: 500, fill: MUTED_D, x: LX, y: 108 }),
      D, ['fadeIn', 0.1, 0.5]
    ),
    text({
      name: 'Headline', text: 'Ship faster.\nScale calmly.', fontSize: 44, fontWeight: 700, letterSpacing: -1.5,
      lineHeight: 1.08, fill: TEXT_D, x: LX, y: 180,
      textEffect: 'fadeUp', textStagger: 0.45, keyframes: { textProgress: kf([0.3, 0, 'linear'], [1.4, 100]) },
    }),
    animate(
      text({
        name: 'Subtitle', text: 'Analytics, automation and reporting\nin one quiet workspace.',
        fontSize: 14, fontWeight: 400, fill: MUTED_D, lineHeight: 1.5, x: LX, y: 254,
      }),
      D, ['slideUpIn', 1.0, 0.7]
    ),
    animate(
      layer({
        name: 'CTA Button', shapeType: 'button', width: 168, height: 44, x: LX, y: 320,
        btnStyle: 'rounded', btnText: 'Start free trial', btnIcon: 'none', btnColor: TEXT_D, btnTextColor: INK,
        btnFontSize: 14, btnFontWeight: 600, btnBorderRadius: 10, btnBorderWidth: 0, btnAnimation: 'clickPress',
        keyframes: { buttonProgress: kf([0, 100], [4.7, 100, 'easeOutCubic'], [4.82, 50, 'easeOutCubic'], [5.0, 100]) },
      }),
      D, ['slideUpIn', 1.4, 0.7]
    ),
    animate(
      text({ name: 'Fine Print', text: 'No credit card required', fontSize: 11, fontWeight: 400, fill: '#5c5c64', x: LX, y: 364 }),
      D, ['fadeIn', 1.8]
    ),

    // ---- Dashboard
    animate(panel({ name: 'Dashboard Panel', width: 300, height: 260, x: 584, y: 232 }), D, ['slideUpIn', 0.6, 0.9]),
    animate(
      text({ name: 'Card Label', text: 'Revenue', fontSize: 12, fontWeight: 500, fill: MUTED_D, x: 461, y: 130 }),
      D, ['fadeIn', 1.0]
    ),
    animate(
      text({
        name: 'Revenue Counter', text: '', fontSize: 30, fontWeight: 600, letterSpacing: -1, fill: TEXT_D, x: 501, y: 160,
        textEffect: 'counter', counterFrom: 0, counterTo: 84290, counterPrefix: '$', counterSeparator: true,
        keyframes: { textProgress: kf([1.2, 0, 'linear'], [2.9, 100]) },
      }),
      D, ['fadeIn', 1.0]
    ),
    animate(
      text({ name: 'Growth', text: '+32.4%', fontSize: 12, fontWeight: 600, fill: '#22c55e', x: 703, y: 163 }),
      D, ['fadeIn', 2.4]
    ),
    layer({
      name: 'Revenue Chart', shapeType: 'graph', width: 260, height: 104, x: 584, y: 238,
      fill: 'transparent', graphType: 'line', graphShowCard: false, graphShowLabels: false, graphShowValues: false,
      graphShowGrid: false, graphShowAxes: false, graphShowDots: false, graphLineWidth: 2,
      graphLineCurvature: 'smooth', graphTextColor: MUTED_D,
      graphData: [32, 45, 38, 62, 58, 84, 112].map((v, i) => ({ id: `r${i}`, label: `${i + 1}`, value: v, color: BLUE })),
      keyframes: { graphProgress: kf([1.2, 0, 'easeInOutCubic'], [2.9, 100]) },
    }),
    animate(layer({ name: 'Divider', shapeType: 'rect', width: 260, height: 1, x: 584, y: 300, fill: LINE_D }), D, ['fadeIn', 1.4]),
    animate(text({ name: 'Goal Label', text: 'Quarterly goal', fontSize: 11.5, fontWeight: 500, fill: MUTED_D, x: 494, y: 322 }), D, ['fadeIn', 1.5]),
    animate(text({ name: 'Goal Value', text: '78%', fontSize: 11.5, fontWeight: 600, fill: TEXT_D, x: 700, y: 322 }), D, ['fadeIn', 1.5]),
    layer({
      name: 'Goal Progress', shapeType: 'bar', width: 260, height: 6, x: 584, y: 342,
      barShape: 'pill', barShowLabel: false, barFillColor: BLUE, barTrackColor: LINE_D,
      keyframes: { barPercentage: kf([1.6, 0, 'easeInOutCubic'], [3.2, 78]) },
    }),

    // ---- Toast
    animate(
      panel({ name: 'Toast', width: 188, height: 38, x: 660, y: 66, borderRadius: 10 }),
      D, ['slideDownIn', 3.0, 0.6], ['floatOut', 6.6, 0.5]
    ),
    animate(
      layer({ name: 'Toast Dot', shapeType: 'circle', width: 7, height: 7, x: 584, y: 66, fill: '#22c55e' }),
      D, ['slideDownIn', 3.0, 0.6], ['floatOut', 6.6, 0.5]
    ),
    animate(
      text({ name: 'Toast Text', text: 'New signup · Acme Inc', fontSize: 12, fontWeight: 500, fill: TEXT_D, x: 668, y: 66 }),
      D, ['slideDownIn', 3.0, 0.6], ['floatOut', 6.6, 0.5]
    ),

    // ---- Cursor click with a small, restrained burst
    layer({
      name: 'Click Burst', shapeType: 'particles', width: 160, height: 160, x: LX, y: 320, startTime: 4.75, endTime: D,
      particleMode: 'burst', particleShape: 'circle', particleCount: 12, particleSize: 3.5, particleSizeVariance: 0.2,
      particleSpread: 360, particleGravity: 0, particleLifetime: 0.7, particleLoop: false, particleSpin: false,
      particleColors: [TEXT_D, BLUE], particleSeed: 7,
    }),
    layer({
      name: 'Cursor', shapeType: 'cursor', width: 60, height: 60, startTime: 3.5,
      cursorType: 'pointer', cursorColor: '#ffffff', cursorSize: 24, cursorPathMode: 'customPath',
      pathPoints: [{ x: 0, y: 0 }, { x: 0, y: 0.5 }], showCursorPath: false, cursorClickAnim: 'none',
      cursorClickTimes: '4.7', cursorClickScale: 0.85, cursorClickDuration: 0.3,
      keyframes: {
        x: kf([3.6, 780, 'easeInOutCubic'], [4.6, 232]),
        y: kf([3.6, 440, 'easeInOutCubic'], [4.6, 326]),
        opacity: kf([3.5, 0], [3.75, 1], [6.2, 1], [6.6, 0]),
      },
    })
  );
}

/* ==========================================================================
   2. Logo Reveal — hairline circle, solid mark, wordmark with an accent dot
   ========================================================================== */
const LOGO_D = 5;
function logoReveal(): Layer[] {
  const D = LOGO_D;
  const MARK_X = 286;
  const toLeft = (to: number) => kf([1.6, 400, 'expoInOut'], [2.4, to]);

  return stack(
    layer({
      name: 'Hairline Circle', shapeType: 'circle', width: 170, height: 170, fill: 'transparent',
      stroke: TEXT_L, borderWidth: 1, borderStyle: 'solid',
      keyframes: {
        scaleX: kf([0.1, 0.2, 'expoOut'], [1.1, 1]), scaleY: kf([0.1, 0.2, 'expoOut'], [1.1, 1]),
        opacity: kf([0.1, 0], [0.4, 1], [1.2, 1], [1.7, 0]),
      },
    }),
    animate(
      layer({
        name: 'Logo Mark', shapeType: 'rect', width: 92, height: 92, borderRadius: 22, fill: TEXT_L,
        keyframes: { x: toLeft(MARK_X) },
      }),
      D, ['popIn', 0.45, 0.7]
    ),
    animate(
      text({ name: 'Logo Glyph', text: 'n', fontSize: 58, fontWeight: 700, fontFamily: 'Space Grotesk', fill: PAPER, y: 219, keyframes: { x: toLeft(MARK_X) } }),
      D, ['fadeIn', 0.75, 0.4]
    ),
    text({
      name: 'Wordmark', text: 'nova', fontSize: 72, fontWeight: 700, fontFamily: 'Space Grotesk', letterSpacing: -3,
      fill: TEXT_L, x: 446, y: 214, startTime: 1.9,
      textEffect: 'tracking', keyframes: { textProgress: kf([1.95, 0, 'linear'], [2.9, 100]) },
    }),
    animate(
      layer({ name: 'Accent Dot', shapeType: 'circle', width: 13, height: 13, x: 532, y: 233, fill: ORANGE, startTime: 2.7 }),
      D, ['popIn', 2.75, 0.5]
    ),
    text({
      name: 'Tagline', text: 'Build the future, faster.', fontSize: 14, fontWeight: 500, fill: MUTED_L,
      x: 446, y: 268, startTime: 2.6,
      textEffect: 'fadeUp', textStagger: 0.6, keyframes: { textProgress: kf([2.65, 0, 'linear'], [3.5, 100]) },
    })
  );
}

/* ==========================================================================
   3. UI Micro-Interactions — three quiet tiles on paper
   ========================================================================== */
const MICRO_D = 5;
function microInteractions(): Layer[] {
  const D = MICRO_D;
  const tile = (name: string, x: number, delay: number) =>
    animate(panel({ name, dark: false, width: 200, height: 220, x, y: 244, borderRadius: 18 }), D, ['slideUpIn', delay, 0.7]);
  const label = (name: string, t: string, x: number, delay: number, extra: Partial<Layer> = {}) =>
    animate(text({ name, text: t, fontSize: 12.5, fontWeight: 500, fill: MUTED_L, x, y: 320, ...extra }), D, ['fadeIn', delay]);

  return stack(
    text({
      name: 'Title', text: 'Micro-interactions', fontSize: 24, fontWeight: 700, letterSpacing: -0.8, fill: TEXT_L, y: 62,
      textEffect: 'fadeUp', keyframes: { textProgress: kf([0, 0, 'linear'], [0.8, 100]) },
    }),
    animate(text({ name: 'Subtitle', text: 'Small moments, made with Nova', fontSize: 12.5, fontWeight: 400, fill: MUTED_L, y: 90 }), D, ['fadeIn', 0.4]),

    // Toggle
    tile('Tile · Toggle', 170, 0.3),
    animate(
      layer({
        name: 'Toggle Switch', shapeType: 'button', width: 84, height: 44, x: 170, y: 228, btnStyle: 'toggle',
        btnHideText: true, btnOnColor: TEXT_L, btnOffColor: '#dcdad5', btnKnobColor: '#ffffff', btnBorderWidth: 0,
        keyframes: { buttonProgress: kf([1.05, 0, 'backOut'], [1.35, 100], [2.85, 100, 'backOut'], [3.15, 0], [4.05, 0, 'backOut'], [4.35, 100]) },
      }),
      D, ['fadeIn', 0.6]
    ),
    label('Label · Toggle', 'Dark mode', 170, 0.7),
    layer({
      name: 'Tap Cursor', shapeType: 'cursor', width: 40, height: 40, x: 192, y: 240, startTime: 0.7,
      cursorType: 'pointer', cursorColor: TEXT_L, cursorSize: 22, cursorPathMode: 'customPath',
      pathPoints: [{ x: 0, y: 0 }, { x: 0, y: 0.5 }], showCursorPath: false, cursorClickAnim: 'none',
      cursorClickTimes: '1.0, 2.8, 4.0', cursorClickScale: 0.85, cursorClickDuration: 0.3,
      keyframes: { opacity: kf([0.7, 0], [0.95, 1]) },
    }),

    // Like
    tile('Tile · Like', 400, 0.45),
    layer({
      name: 'Heart Burst', shapeType: 'particles', width: 150, height: 150, x: 400, y: 226, startTime: 1.571, endTime: D,
      particleMode: 'burst', particleShape: 'circle', particleCount: 8, particleSize: 4, particleSizeVariance: 0.2,
      particleSpread: 360, particleGravity: 0, particleLifetime: 0.6, particleLoop: true, particleInterval: 1.4286,
      particleColors: ['#ff3b30'], particleSpin: false, particleSeed: 5,
    }),
    animate(
      text({
        name: 'Heart', text: '♥', fontSize: 64, fontWeight: 400, fill: '#ff3b30', x: 400, y: 224,
        loopBehavior: 'heartbeat', loopSpeed: 0.7, loopAmount: 140,
      }),
      D, ['popIn', 0.9, 0.6]
    ),
    label('Label · Likes', '', 400, 0.85, {
      textEffect: 'counter', counterFrom: 2400, counterTo: 2481, counterSuffix: ' likes', counterSeparator: true,
      keyframes: { textProgress: kf([0.9, 0, 'linear'], [3.0, 100]) },
    }),

    // Upload → done
    tile('Tile · Upload', 630, 0.6),
    animate(
      layer({
        name: 'Upload Ring', shapeType: 'bar', width: 96, height: 96, x: 630, y: 226, barShape: 'radial',
        barThickness: 4, barFillColor: TEXT_L, barTrackColor: '#ebe9e4', barShowLabel: true,
        barLabelColor: TEXT_L, barFontSize: 17, endTime: 3.2,
        keyframes: { barPercentage: kf([0.9, 0, 'easeInOutCubic'], [2.6, 100]) },
      }),
      D, ['fadeIn', 0.7], ['popOut', 2.65, 0.35]
    ),
    animate(
      layer({ name: 'Success Badge', shapeType: 'circle', width: 72, height: 72, x: 630, y: 226, fill: TEXT_L, startTime: 2.7 }),
      D, ['popIn', 2.75, 0.5]
    ),
    animate(text({ name: 'Check Mark', text: '✓', fontSize: 34, fontWeight: 700, fill: '#ffffff', x: 630, y: 226, startTime: 2.8 }), D, ['popIn', 2.9, 0.45]),
    label('Label · Uploading', 'Uploading…', 630, 0.75, { endTime: 2.7 }),
    text({
      name: 'Label · Done', text: 'Upload complete', fontSize: 12.5, fontWeight: 500, fill: TEXT_L, x: 630, y: 320, startTime: 2.7,
      textEffect: 'typewriter', keyframes: { textProgress: kf([2.7, 0, 'linear'], [3.3, 100]) },
    })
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

  const cards = stats.flatMap((s, i) => {
    const t0 = 0.5 + i * 0.12;
    return [
      animate(panel({ name: `KPI Card · ${s.label}`, width: 220, height: 96, x: s.x, y: 160, borderRadius: 14 }), D, ['slideUpIn', t0, 0.7]),
      animate(
        text({
          name: `KPI Value · ${s.label}`, text: '', fontSize: 32, fontWeight: 600, letterSpacing: -1.2, fill: TEXT_D,
          x: s.x, y: 150, textEffect: 'counter', counterFrom: s.from, counterTo: s.to, counterDecimals: s.dec,
          counterPrefix: s.prefix, counterSuffix: s.suffix,
          keyframes: { textProgress: kf([t0 + 0.3, 0, 'linear'], [t0 + 1.9, 100]) },
        }),
        D, ['slideUpIn', t0, 0.7]
      ),
      animate(
        text({ name: `KPI Label · ${s.label}`, text: s.label, fontSize: 11.5, fontWeight: 500, fill: MUTED_D, x: s.x, y: 184 }),
        D, ['slideUpIn', t0, 0.7]
      ),
    ];
  });

  const quarters = [18, 24, 29, 33, 38, 44, 51, 63];
  return stack(
    animate(text({ name: 'Kicker', text: 'ANNUAL REPORT 2025', fontSize: 10.5, fontWeight: 600, letterSpacing: 3, fill: BLUE, y: 32 }), D, ['fadeIn', 0.0, 0.5]),
    text({
      name: 'Headline', text: 'A year of steady growth', fontSize: 28, fontWeight: 600, letterSpacing: -1, fill: TEXT_D, y: 66,
      textEffect: 'fadeUp', textStagger: 0.5, keyframes: { textProgress: kf([0.1, 0, 'linear'], [1.0, 100]) },
    }),
    ...cards,
    animate(panel({ name: 'Chart Panel', width: 692, height: 192, y: 330, borderRadius: 14 }), D, ['fadeIn', 1.2, 0.6]),
    layer({
      name: 'Quarterly Revenue Chart', shapeType: 'graph', width: 640, height: 160, y: 336, fill: 'transparent',
      graphType: 'column', graphShowCard: false, graphShowLabels: true, graphShowValues: true, graphShowGrid: false,
      graphShowAxes: false, graphBarRadius: 4, graphBarSpacing: 22, graphTextColor: MUTED_D, graphFontScale: 0.85,
      graphData: quarters.map((v, i) => ({
        id: `q${i}`,
        label: `Q${(i % 4) + 1} ${i < 4 ? '24' : '25'}`,
        value: v,
        color: i === quarters.length - 1 ? BLUE : '#34343b',
      })),
      keyframes: { graphProgress: kf([1.5, 0, 'easeOutCubic'], [3.4, 100]) },
    }),
    animate(
      text({ name: 'Callout', text: 'Best quarter yet ↗', fontSize: 12, fontWeight: 600, fill: BLUE, x: 640, y: 254 }),
      D, ['slideUpIn', 3.7, 0.6]
    )
  );
}

/* ==========================================================================
   5. Kinetic Brand Promo — three words, white on black, one accent
   ========================================================================== */
const PROMO_D = 6;
function kineticPromo(): Layer[] {
  const D = PROMO_D;
  const word = (p: LayerInit & { text: string }) =>
    text({ fontSize: 104, fontWeight: 700, fontFamily: 'Space Grotesk', letterSpacing: -4, fill: TEXT_D, ...p });

  return stack(
    // Thin baseline that draws across under each word
    layer({
      name: 'Baseline', shapeType: 'rect', width: 520, height: 2, y: 292, fill: LINE_D,
      keyframes: { scaleX: kf([0, 0, 'expoOut'], [0.8, 1]), opacity: kf([3.8, 1], [4.1, 0]) },
    }),
    layer({
      name: 'Progress Tick', shapeType: 'rect', width: 520, height: 2, y: 292, fill: ORANGE,
      keyframes: { scaleX: kf([0, 0, 'linear'], [3.9, 1]), x: kf([0, 140, 'linear'], [3.9, 400]), opacity: kf([3.8, 1], [4.1, 0]) },
    }),

    animate(
      word({
        name: 'Word · BUILD', text: 'Build.', endTime: 1.4,
        textEffect: 'fadeUp', textStagger: 0.35, keyframes: { textProgress: kf([0, 0, 'linear'], [0.7, 100]) },
      }),
      D, ['floatOut', 1.05, 0.35]
    ),
    animate(
      word({ name: 'Word · LAUNCH', text: 'Launch.', startTime: 1.3, endTime: 2.7, echoEnabled: true, echoCount: 4, echoDelay: 0.03, echoFalloff: 0.45 }),
      D, ['slideFromRight', 1.3, 0.55], ['exitLeft', 2.32, 0.38]
    ),
    animate(
      word({
        name: 'Word · GROW', text: 'Grow.', startTime: 2.6, endTime: 4.0, fill: ORANGE,
        textEffect: 'tracking', keyframes: { textProgress: kf([2.6, 0, 'linear'], [3.3, 100]) },
      }),
      D, ['fadeOut', 3.65, 0.3]
    ),

    // Finale
    text({
      name: 'Finale · Headline', text: 'All with Nova.', fontSize: 52, fontWeight: 700, fontFamily: 'Space Grotesk',
      letterSpacing: -2, fill: TEXT_D, y: 206, startTime: 3.95,
      textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([3.95, 0, 'linear'], [4.7, 100]) },
    }),
    animate(
      text({ name: 'Finale · URL', text: 'nova.app', fontSize: 15, fontWeight: 500, fill: MUTED_D, y: 258, startTime: 4.3 }),
      D, ['fadeIn', 4.4, 0.5]
    ),
    animate(
      layer({ name: 'Finale · Underline', shapeType: 'rect', width: 64, height: 1.5, y: 272, fill: ORANGE, startTime: 4.5 }),
      D, ['stretchIn', 4.6, 0.6]
    )
  );
}

/* ==========================================================================
   6. AI Product Film — 20s story with sound: logo → dashboard → pull-back →
      new updates → AI chat → feature carousel → star wipe → end card
   ========================================================================== */
const FILM_D = 20;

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

/** Sound effect layer */
function sfx(name: string, effect: Layer['soundEffect'], start: number, length: number, volume = 70): Layer {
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
    endTime: Math.min(FILM_D, start + length),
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

/** Invisible parent used as a camera / group rig */
function rig(p: LayerInit): Layer {
  return layer({ type: 'group', shapeType: undefined, isGroup: true, fill: 'transparent', width: 10, height: 10, ...p });
}

/** Attach to a rig: local coordinates, inherits the rig's time range unless overridden */
function child(parent: Layer, l: Layer): Layer {
  return {
    ...l,
    parentId: parent.id,
    startTime: l.startTime ?? parent.startTime,
    endTime: l.endTime ?? parent.endTime,
  };
}

function aiProductFilm(): Layer[] {
  const D = FILM_D;
  const SUB = '#1c1c21';

  /* ---------------- Scene 1 + 2 + 3: logo → dashboard → pull-back (0 – 6.7s) */
  const horizon = layer({
    name: 'Horizon Arc', shapeType: 'circle', width: 1500, height: 1500, fill: 'transparent',
    stroke: '#2c2c33', borderWidth: 1, borderStyle: 'solid', endTime: 4.4,
    keyframes: { y: kf([0, 1140, 'expoOut'], [1.2, 1095]), opacity: kf([0, 0], [0.6, 1], [3.9, 1], [4.3, 0]) },
  });

  const star = layer({
    name: 'Brand Star', shapeType: 'star', sides: 4, width: 30, height: 30, borderRadius: 2, fill: TEXT_D, endTime: 4.3,
    keyframes: {
      x: kf([0, 334], [1.15, 334, 'expoInOut'], [1.75, 400]),
      y: kf([0, 225], [1.15, 225, 'expoInOut'], [1.75, 58]),
      scaleX: kf([0, 0, 'backOut'], [0.6, 1], [1.15, 1, 'expoInOut'], [1.75, 0.55], [3.9, 0.55, 'easeInCubic'], [4.25, 0]),
      scaleY: kf([0, 0, 'backOut'], [0.6, 1], [1.15, 1, 'expoInOut'], [1.75, 0.55], [3.9, 0.55, 'easeInCubic'], [4.25, 0]),
      rotation: kf([0, -90, 'expoOut'], [0.8, 0]),
    },
  });
  const logoWord = animate(
    text({
      name: 'Logo Word', text: 'Nova', fontSize: 46, fontWeight: 600, letterSpacing: -1.5, fill: TEXT_D, x: 410, endTime: 1.6,
      textEffect: 'tracking', keyframes: { textProgress: kf([0.15, 0, 'linear'], [0.95, 100]) },
    }),
    D, ['fadeOut', 1.1, 0.35]
  );

  const titleLines = [
    animate(layer({ name: 'Title Rule L', shapeType: 'rect', width: 110, height: 1, x: 322, y: 58, fill: LINE_D, endTime: 4.3 }), D, ['stretchIn', 1.6, 0.6], ['fadeOut', 3.9, 0.3]),
    animate(layer({ name: 'Title Rule R', shapeType: 'rect', width: 110, height: 1, x: 478, y: 58, fill: LINE_D, endTime: 4.3 }), D, ['stretchIn', 1.6, 0.6], ['fadeOut', 3.9, 0.3]),
    animate(
      text({
        name: 'Scene Title', text: 'Smart control', fontSize: 24, fontWeight: 600, letterSpacing: -0.6, fill: TEXT_D, y: 88, endTime: 4.3,
        textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([1.6, 0, 'linear'], [2.2, 100]) },
      }),
      D, ['fadeOut', 3.9, 0.3]
    ),
    animate(text({ name: 'Scene Subtitle', text: 'Your customized dashboard', fontSize: 13, fontWeight: 400, fill: MUTED_D, y: 113, endTime: 4.3 }), D, ['fadeIn', 1.85, 0.5], ['fadeOut', 3.9, 0.3]),
  ];

  // Camera rig for the dashboard: rises in, then pulls back, then pushes through
  const dash = rig({
    name: '[Rig] Dashboard Camera', x: 400, y: 225, startTime: 1.4, endTime: 6.75,
    keyframes: {
      scaleX: kf([4.2, 1, 'expoInOut'], [5.0, 0.6], [6.3, 0.6, 'easeInCubic'], [6.7, 1.6]),
      scaleY: kf([4.2, 1, 'expoInOut'], [5.0, 0.6], [6.3, 0.6, 'easeInCubic'], [6.7, 1.6]),
      y: kf([4.2, 225, 'expoInOut'], [5.0, 205]),
      opacity: kf([6.3, 1, 'easeInCubic'], [6.7, 0]),
    },
  });
  const inDash = (l: Layer) => child(dash, animate(l, D, ['slideUpIn', 1.45, 1.0]));
  // Window occupies local x −280…280, y −70…220 (bottom bleeds off canvas at first)
  const WL = -280;
  const dashLayers: Layer[] = [
    inDash(panel({ name: 'Window', width: 560, height: 290, x: 0, y: 75, borderRadius: 14 })),
    inDash(text({ name: 'Window Brand', text: '✦ Nova', fontSize: 11, fontWeight: 600, fill: TEXT_D, x: leftX('✦ Nova', WL + 18, 11), y: -52 })),
    inDash(layer({ name: 'Search Field', shapeType: 'rect', width: 170, height: 20, x: -88, y: -52, borderRadius: 10, fill: SUB })),
    inDash(text({ name: 'Search Hint', text: 'Search', fontSize: 10, fontWeight: 400, fill: '#5d5d66', x: leftX('Search', -162, 10), y: -52 })),
    ...[226, 244, 262].map((x, i) =>
      inDash(layer({ name: `Window Button ${i + 1}`, shapeType: 'circle', width: 11, height: 11, x, y: -52, fill: SUB }))
    ),
    inDash(layer({ name: 'Top Divider', shapeType: 'rect', width: 560, height: 1, x: 0, y: -36, fill: LINE_D })),
    inDash(layer({ name: 'Sidebar Divider', shapeType: 'rect', width: 1, height: 255, x: -160, y: 92, fill: LINE_D })),
    inDash(layer({ name: 'Nav Highlight', shapeType: 'rect', width: 104, height: 22, x: -218, y: -14, borderRadius: 6, fill: SUB })),
    ...['Dashboard', 'Tasks', 'Calendar', 'Messages', 'Settings'].map((t, i) =>
      inDash(text({ name: `Nav · ${t}`, text: t, fontSize: 10.5, fontWeight: i === 0 ? 600 : 400, fill: i === 0 ? TEXT_D : MUTED_D, x: leftX(t, WL + 22, 10.5), y: -14 + i * 24 }))
    ),
    inDash(text({ name: 'Greeting', text: 'Hello, Mark', fontSize: 17, fontWeight: 600, letterSpacing: -0.4, fill: TEXT_D, x: leftX('Hello, Mark', -140, 17, 0.55), y: -10 })),
  ];
  const ask = child(
    dash,
    text({
      name: 'Greeting Prompt', text: 'How can I help you today?', fontSize: 17, fontWeight: 600, letterSpacing: -0.4, fill: BLUE,
      x: leftX('How can I help you today?', -140, 17, 0.53), y: 13, startTime: 2.2,
      textEffect: 'typewriter', keyframes: { textProgress: kf([2.25, 0, 'linear'], [3.05, 100]) },
    })
  );
  const chips = ['Create', 'Analyze', 'Schedule'].map((t, i) => {
    const w = t.length * 6.2 + 22;
    const x0 = -140 + [0, 62, 132][i] + w / 2;
    return [
      child(dash, animate(layer({ name: `Chip · ${t}`, shapeType: 'pill', width: w, height: 22, x: x0, y: 42, fill: 'transparent', stroke: LINE_D, borderWidth: 1, borderStyle: 'solid', startTime: 3.0, endTime: 5.0 }), D, ['popIn', 3.05 + i * 0.08, 0.4], ['fadeOut', 4.85, 0.2])),
      child(dash, animate(text({ name: `Chip Text · ${t}`, text: t, fontSize: 10, fontWeight: 500, fill: MUTED_D, x: x0, y: 42, startTime: 3.0, endTime: 5.0 }), D, ['popIn', 3.05 + i * 0.08, 0.4], ['fadeOut', 4.85, 0.2])),
    ];
  }).flat();

  // Page 1 cards (fade out at the page switch)
  const p1 = (l: Layer) => child(dash, animate({ ...l, endTime: 5.2 }, D, ['slideUpIn', 1.55, 1.0], ['fadeOut', 4.95, 0.25]));
  const page1: Layer[] = [
    p1(panel({ name: 'Card · Welcome', width: 176, height: 118, x: -52, y: 140, borderRadius: 10, fill: '#18181c' })),
    p1(text({ name: 'Welcome Label', text: 'Welcome back', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: leftX('Welcome back', -126, 9.5), y: 96 })),
    p1(text({ name: 'Welcome Name', text: 'Mark Smith', fontSize: 13, fontWeight: 600, fill: TEXT_D, x: leftX('Mark Smith', -126, 13, 0.55), y: 114 })),
    ...[140, 156, 172].map((y, i) => p1(layer({ name: `Welcome Line ${i + 1}`, shapeType: 'rect', width: [130, 104, 70][i], height: 6, x: -126 + [130, 104, 70][i] / 2, y, borderRadius: 3, fill: SUB }))),
    p1(panel({ name: 'Card · Tasks', width: 128, height: 118, x: 106, y: 140, borderRadius: 10, fill: '#18181c' })),
    p1(text({ name: 'Tasks Label', text: 'Task completion', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: 106, y: 96 })),
    p1(layer({
      name: 'Tasks Ring', shapeType: 'bar', width: 66, height: 66, x: 106, y: 148, barShape: 'radial', barThickness: 4,
      barFillColor: BLUE, barTrackColor: SUB, barShowLabel: true, barLabelColor: TEXT_D, barFontSize: 12,
      keyframes: { barPercentage: kf([2.3, 0, 'easeInOutCubic'], [3.2, 80], [3.6, 80, 'easeInOutCubic'], [4.0, 90]) },
    })),
    p1(panel({ name: 'Card · Activity', width: 96, height: 118, x: 228, y: 140, borderRadius: 10, fill: '#18181c' })),
    p1(text({ name: 'Activity Label', text: 'Activity', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: 228, y: 96 })),
    p1(layer({
      name: 'Activity Bars', shapeType: 'graph', width: 76, height: 70, x: 228, y: 150, fill: 'transparent', graphType: 'column',
      graphShowCard: false, graphShowLabels: false, graphShowValues: false, graphShowGrid: false, graphShowAxes: false,
      graphBarRadius: 2, graphBarSpacing: 5,
      graphData: [30, 52, 41, 66, 80].map((v, i) => ({ id: `a${i}`, label: '', value: v, color: i === 4 ? BLUE : '#2e2e35' })),
      keyframes: { graphProgress: kf([2.4, 0, 'easeOutCubic'], [3.4, 100]) },
    })),
  ];
  // Page 2: analytics (after the pull-back)
  const p2 = (l: Layer) => child(dash, animate({ ...l, startTime: 5.0 }, D, ['fadeIn', 5.1, 0.35]));
  const page2: Layer[] = [
    p2(panel({ name: 'Card · Analytics', width: 412, height: 118, x: 67, y: 140, borderRadius: 10, fill: '#18181c' })),
    p2(text({ name: 'Analytics Label', text: 'Analytics', fontSize: 9.5, fontWeight: 400, fill: MUTED_D, x: leftX('Analytics', -126, 9.5), y: 96 })),
    p2(text({ name: 'Documents Stat', text: '1,024 documents', fontSize: 9.5, fontWeight: 600, fill: TEXT_D, x: leftX('1,024 documents', 168, 9.5), y: 96 })),
    p2(layer({
      name: 'Analytics Chart', shapeType: 'graph', width: 380, height: 96, x: 67, y: 148, fill: 'transparent', graphType: 'column',
      graphShowCard: false, graphShowLabels: false, graphShowValues: false, graphShowGrid: false, graphShowAxes: false,
      graphBarRadius: 2, graphBarSpacing: 6,
      graphData: [22, 35, 28, 44, 38, 52, 47, 61, 56, 70, 64, 82].map((v, i) => ({ id: `b${i}`, label: '', value: v, color: i === 11 ? BLUE : '#2e2e35' })),
      keyframes: { graphProgress: kf([5.2, 0, 'easeOutCubic'], [6.0, 100]) },
    })),
  ];

  // Floating chips & suggestion card (outside the window, leave before the pull-back)
  const floatLoop = { loopBehavior: 'float' as const, loopSpeed: 0.35, loopAmount: 35 };
  const floating: Layer[] = [
    animate(panel({ name: 'Chip · Calendar', width: 96, height: 28, x: 132, y: 296, borderRadius: 8, startTime: 2.5, endTime: 4.3, ...floatLoop }), D, ['slideFromLeft', 2.55, 0.6], ['fadeOut', 3.95, 0.3]),
    animate(text({ name: 'Chip Text · Calendar', text: '▦  Calendar', fontSize: 10.5, fontWeight: 500, fill: TEXT_D, x: 132, y: 296, startTime: 2.5, endTime: 4.3, ...floatLoop }), D, ['slideFromLeft', 2.55, 0.6], ['fadeOut', 3.95, 0.3]),
    animate(panel({ name: 'Chip · Chat', width: 76, height: 28, x: 118, y: 332, borderRadius: 8, startTime: 2.6, endTime: 4.3, ...floatLoop }), D, ['slideFromLeft', 2.7, 0.6], ['fadeOut', 3.95, 0.3]),
    animate(text({ name: 'Chip Text · Chat', text: '◌  Chat', fontSize: 10.5, fontWeight: 500, fill: TEXT_D, x: 118, y: 332, startTime: 2.6, endTime: 4.3, ...floatLoop }), D, ['slideFromLeft', 2.7, 0.6], ['fadeOut', 3.95, 0.3]),
    animate(panel({ name: 'Suggestion Card', width: 158, height: 74, x: 684, y: 236, borderRadius: 10, startTime: 2.8, endTime: 4.3, ...floatLoop }), D, ['slideFromRight', 2.85, 0.65], ['fadeOut', 3.95, 0.3]),
    animate(text({ name: 'Suggestion Label', text: 'Suggestion', fontSize: 9, fontWeight: 500, fill: BLUE, x: leftX('Suggestion', 618, 9), y: 214, startTime: 2.8, endTime: 4.3, ...floatLoop }), D, ['slideFromRight', 2.85, 0.65], ['fadeOut', 3.95, 0.3]),
    animate(text({ name: 'Suggestion Text', text: 'Analyze, customize and\nunderstand any query', fontSize: 10, fontWeight: 500, fill: TEXT_D, lineHeight: 1.4, textAlign: 'left', x: 672, y: 244, startTime: 2.8, endTime: 4.3, ...floatLoop }), D, ['slideFromRight', 2.85, 0.65], ['fadeOut', 3.95, 0.3]),
  ];

  // Pull-back context: big faint wordmark + side tiles
  const context: Layer[] = [
    animate(text({ name: 'Backdrop Wordmark', text: 'Nova', fontSize: 170, fontWeight: 700, letterSpacing: -8, fill: '#16161a', y: 92, startTime: 4.2, endTime: 6.7 }), D, ['slideUpIn', 4.3, 0.8], ['fadeOut', 6.25, 0.35]),
    ...[
      [92, 150], [92, 310], [708, 150], [708, 310],
    ].map(([x, y], i) =>
      animate(panel({ name: `Context Tile ${i + 1}`, width: 150, height: 130, x, y, borderRadius: 12, opacity: 0.55, startTime: 4.3, endTime: 6.7 }), D, ['fadeIn', 4.5 + i * 0.08, 0.5], ['fadeOut', 6.2, 0.3])
    ),
  ];

  /* ---------------- Scene 4: New Updates (6.6 – 9.0s) */
  const ringsT = 6.65;
  const updates: Layer[] = [
    ...[372, 252].map((w, i) =>
      animate(
        layer({ name: `Update Ring ${i + 1}`, shapeType: 'circle', width: w, height: w, fill: 'transparent', stroke: i === 0 ? '#1f1f25' : LINE_D, borderWidth: 1, borderStyle: 'solid', startTime: ringsT, endTime: 9.0 }),
        D, ['zoomIn', ringsT + i * 0.08, 0.8], ['zoomOut', 8.65, 0.35]
      )
    ),
    animate(
      layer({ name: 'Update Core', shapeType: 'circle', width: 150, height: 150, fill: INK_2, stroke: '#34343c', borderWidth: 1, borderStyle: 'solid', startTime: ringsT, endTime: 9.0 }),
      D, ['popIn', ringsT + 0.1, 0.6], ['popOut', 8.65, 0.35]
    ),
    animate(
      text({
        name: 'Update Title', text: 'New\nupdates', fontSize: 30, fontWeight: 700, letterSpacing: -1, lineHeight: 1.0, fill: TEXT_D, startTime: ringsT + 0.2, endTime: 9.0,
        textEffect: 'fadeUp', textStagger: 0.4, keyframes: { textProgress: kf([ringsT + 0.25, 0, 'linear'], [ringsT + 0.9, 100]) },
      }),
      D, ['popOut', 8.65, 0.35]
    ),
  ];
  const orbit = rig({ name: '[Rig] Orbit', startTime: ringsT, endTime: 9.0, loopBehavior: 'spin', loopSpeed: 0.07, loopAmount: 100 });
  const icons = ['✎', '▥', '✦', '＋', '◔'].flatMap((g, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * 126;
    const y = Math.sin(a) * 126;
    const t = ringsT + 0.35 + i * 0.09;
    const upright = { loopBehavior: 'spin' as const, loopSpeed: 0.07, loopAmount: -100 }; // cancels the rig's spin
    return [
      child(orbit, animate(layer({ name: `Orbit Icon ${i + 1}`, shapeType: 'circle', width: 40, height: 40, x, y, fill: INK_2, stroke: '#34343c', borderWidth: 1, borderStyle: 'solid', ...upright }), D, ['popIn', t, 0.5], ['popOut', 8.6, 0.3])),
      child(orbit, animate(text({ name: `Orbit Glyph ${i + 1}`, text: g, fontSize: 18, fontWeight: 500, fill: i === 2 ? BLUE : TEXT_D, x, y, ...upright }), D, ['popIn', t, 0.5], ['popOut', 8.6, 0.3])),
    ];
  });

  /* ---------------- Scene 5: AI chat (9.0 – 13.0s) */
  const chatGrid: Layer[] = [
    ...[232, 568].map((x, i) => animate(layer({ name: `Chat Grid V${i + 1}`, shapeType: 'rect', width: 1, height: 450, x, fill: '#17171b', startTime: 9.0, endTime: 13.45 }), D, ['fadeIn', 9.0, 0.6], ['fadeOut', 13.15, 0.3])),
    ...[144, 352].map((y, i) => animate(layer({ name: `Chat Grid H${i + 1}`, shapeType: 'rect', width: 800, height: 1, y, fill: '#17171b', startTime: 9.0, endTime: 13.45 }), D, ['fadeIn', 9.0, 0.6], ['fadeOut', 13.15, 0.3])),
  ];
  // Question rig: typed in a field, then lifts up into a sent bubble
  const qRig = rig({
    name: '[Rig] Question', startTime: 9.0, endTime: 13.45,
    keyframes: { y: kf([10.35, 205, 'expoInOut'], [10.95, 128]), x: kf([10.35, 400, 'expoInOut'], [10.95, 392]), opacity: kf([13.15, 1], [13.45, 0]) },
  });
  const question = 'How can Nova help my team?';
  const chatQ: Layer[] = [
    child(qRig, animate(panel({ name: 'Question Field', width: 300, height: 40, borderRadius: 12, x: 0, y: 0 }), D, ['slideUpIn', 9.05, 0.6])),
    child(qRig, animate(text({ name: 'Question Author', text: 'Mark Smith', fontSize: 10, fontWeight: 500, fill: MUTED_D, x: leftX('Mark Smith', -146, 10), y: -32 }), D, ['fadeIn', 9.2, 0.4])),
    child(qRig, text({
      name: 'Question Text', text: question, fontSize: 13, fontWeight: 500, fill: TEXT_D, x: leftX(question, -136, 13, 0.52), y: 0, startTime: 9.25,
      textEffect: 'typewriter', keyframes: { textProgress: kf([9.3, 0, 'linear'], [10.25, 100]) },
    })),
    child(qRig, animate(layer({ name: 'Author Avatar', shapeType: 'circle', width: 30, height: 30, x: -176, y: 0, fill: SUB, stroke: '#34343c', borderWidth: 1, borderStyle: 'solid', startTime: 10.3 }), D, ['popIn', 10.4, 0.45])),
    child(qRig, animate(text({ name: 'Author Initial', text: 'M', fontSize: 12, fontWeight: 600, fill: TEXT_D, x: -176, y: 0, startTime: 10.3 }), D, ['popIn', 10.4, 0.45])),
  ];
  const aiX = 566;
  const chatA: Layer[] = [
    animate(layer({ name: 'AI Avatar', shapeType: 'circle', width: 32, height: 32, x: aiX, y: 186, fill: BLUE, startTime: 10.85, endTime: 13.45 }), D, ['popIn', 10.9, 0.5], ['fadeOut', 13.15, 0.3]),
    animate(text({ name: 'AI Glyph', text: '✦', fontSize: 14, fontWeight: 600, fill: '#ffffff', x: aiX, y: 186, startTime: 10.85, endTime: 13.45 }), D, ['popIn', 10.95, 0.5], ['fadeOut', 13.15, 0.3]),
    animate(text({ name: 'AI Label', text: 'Nova AI', fontSize: 10, fontWeight: 500, fill: MUTED_D, x: aiX - 46, y: 172, startTime: 10.9, endTime: 13.45 }), D, ['fadeIn', 11.0, 0.4], ['fadeOut', 13.15, 0.3]),
    ...[0, 1, 2].map((i) =>
      layer({
        name: `Typing Dot ${i + 1}`, shapeType: 'circle', width: 6, height: 6, x: aiX - 46 + i * 11, y: 192, fill: MUTED_D,
        startTime: 11.0 + i * 0.12, endTime: 11.9, loopBehavior: 'bounce', loopSpeed: 2.2, loopAmount: 22,
      })
    ),
  ];
  const ansRig = rig({
    name: '[Rig] Answer', x: 418, y: 270, startTime: 11.85, endTime: 13.45,
    keyframes: { scaleY: kf([11.9, 0.15, 'expoOut'], [12.45, 1]), opacity: kf([11.9, 0], [12.1, 1], [13.15, 1], [13.45, 0]) },
  });
  const bullets = ['Understands natural language, even unclear asks', 'Real-time answers to your team’s questions', 'Organizes projects for you, automatically'];
  const chatAns: Layer[] = [
    child(ansRig, panel({ name: 'Answer Card', width: 336, height: 118, borderRadius: 12, x: 0, y: 0 })),
    ...bullets.flatMap((b, i) => {
      const y = -32 + i * 30;
      const t0 = 12.1 + i * 0.15;
      return [
        child(ansRig, animate(layer({ name: `Bullet ${i + 1}`, shapeType: 'circle', width: 5, height: 5, x: -146, y, fill: BLUE }), D, ['fadeIn', t0, 0.3])),
        child(ansRig, text({
          name: `Answer ${i + 1}`, text: b, fontSize: 11, fontWeight: 400, fill: i === 0 ? TEXT_D : '#c9c9cf', x: leftX(b, -134, 11, 0.5), y,
          textEffect: 'fadeUp', textStagger: 0.3, keyframes: { textProgress: kf([t0, 0, 'linear'], [t0 + 0.5, 100]) },
        })),
      ];
    }),
  ];

  /* ---------------- Scene 6: feature carousel (13.0 – 15.95s) */
  const features = [
    ['✎', 'Write'], ['▥', 'Analyze'], ['✓', 'Automate'], ['✦', 'Ask AI'], ['⌘', 'Shortcuts'],
  ];
  // Draw order back → front by depth (outer cards first, centre card last)
  const carousel: Layer[] = [0, 4, 1, 3, 2].map((i) => [features[i], i] as const).flatMap(([[g, label], i]) => {
    // Cards sit on a shallow arc and scroll one step left; transforms are baked as keyframes
    const samples = (fn: (s: number) => number): Keyframe[] => {
      const out: Keyframe[] = [];
      for (let t = 13.45; t <= 15.95 + 1e-6; t += 0.1) {
        const p = Math.min(1, Math.max(0, (t - 14.0) / 1.75));
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        out.push({ time: Math.round(t * 100) / 100, value: Math.round(fn(ease * 1.0) * 1000) / 1000 });
      }
      return out;
    };
    const u = (s: number) => i - 2 - s;
    const xOf = (s: number) => 400 + Math.sin(u(s) * 0.62) * 300;
    const depth = (s: number) => Math.cos(u(s) * 0.62);
    const intro = 13.45 + Math.abs(i - 2) * 0.1;
    const card = rig({
      name: `[Rig] Card · ${label}`, startTime: 13.4, endTime: 15.95,
      keyframes: {
        x: samples(xOf),
        y: samples((s) => 228 + (1 - depth(s)) * 26),
        scaleX: samples((s) => 0.62 + 0.38 * depth(s)),
        scaleY: samples((s) => 0.7 + 0.3 * depth(s)),
        opacity: samples((s) => Math.max(0, Math.min(1, 0.2 + 0.8 * depth(s)))).map((k) =>
          k.time < intro ? { ...k, value: 0 } : k.time < intro + 0.3 ? { ...k, value: k.value * ((k.time - intro) / 0.3) } : k
        ),
      },
    });
    return [
      card,
      child(card, panel({ name: `Card Panel · ${label}`, width: 140, height: 176, borderRadius: 14, x: 0, y: 0 })),
      child(card, layer({ name: `Card Icon Ring · ${label}`, shapeType: 'circle', width: 46, height: 46, x: 0, y: -36, fill: SUB, stroke: '#34343c', borderWidth: 1, borderStyle: 'solid' })),
      child(card, text({ name: `Card Glyph · ${label}`, text: g, fontSize: 18, fontWeight: 500, fill: i === 3 ? BLUE : TEXT_D, x: 0, y: -36 })),
      child(card, text({ name: `Card Title · ${label}`, text: label, fontSize: 13, fontWeight: 600, fill: TEXT_D, x: 0, y: 18 })),
      child(card, layer({ name: `Card Line A · ${label}`, shapeType: 'rect', width: 96, height: 5, x: 0, y: 44, borderRadius: 2.5, fill: SUB })),
      child(card, layer({ name: `Card Line B · ${label}`, shapeType: 'rect', width: 64, height: 5, x: 0, y: 58, borderRadius: 2.5, fill: SUB })),
    ];
  });

  /* ---------------- Scene 7 + 8: star wipe → end card (15.4 – 20s) */
  const wipeStar = layer({
    name: 'Star Wipe', shapeType: 'star', sides: 4, width: 40, height: 40, borderRadius: 3, fill: TEXT_D, startTime: 15.4,
    keyframes: {
      scaleX: kf([15.45, 0, 'easeInCubic'], [15.95, 26, 'expoOut'], [16.55, 0.75]),
      scaleY: kf([15.45, 0, 'easeInCubic'], [15.95, 26, 'expoOut'], [16.55, 0.75]),
      rotation: kf([15.45, -45, 'easeInCubic'], [15.95, 0, 'expoOut'], [16.55, 90]),
      x: kf([15.45, 400], [16.15, 400, 'expoInOut'], [16.75, 334]),
      y: kf([15.45, 225], [16.15, 225, 'expoInOut'], [16.75, 207]),
    },
  });
  const endCard: Layer[] = [
    animate(
      layer({ name: 'End Horizon', shapeType: 'circle', width: 1500, height: 1500, fill: 'transparent', stroke: BLUE, borderWidth: 1, borderStyle: 'solid', startTime: 16.5, opacity: 0.55, keyframes: { y: kf([16.6, 1190, 'expoOut'], [17.6, 1118]) } }),
      D, ['fadeIn', 16.6, 0.8]
    ),
    text({
      name: 'End Wordmark', text: 'Nova', fontSize: 46, fontWeight: 600, letterSpacing: -1.5, fill: TEXT_D, x: 410, y: 205, startTime: 16.5,
      textEffect: 'tracking', keyframes: { textProgress: kf([16.55, 0, 'linear'], [17.35, 100]) },
    }),
    text({
      name: 'End Tagline', text: 'Discover Nova today', fontSize: 14, fontWeight: 400, fill: MUTED_D, x: 392, y: 252, startTime: 17.0,
      textEffect: 'fadeUp', textStagger: 0.5, keyframes: { textProgress: kf([17.05, 0, 'linear'], [17.8, 100]) },
    }),
  ];

  /* ---------------- Sound design */
  const sound: Layer[] = [
    sfx('Music Bed', 'ambientBed', 0, D, 42),
    sfx('Logo Shimmer', 'shimmer', 0.15, 1.1, 55),
    sfx('Logo Lift', 'swish', 1.15, 0.3, 45),
    sfx('Dashboard Rise', 'whoosh', 1.4, 0.5, 55),
    sfx('Prompt Typing', 'typing', 2.25, 0.8, 40),
    sfx('Chip Pop 1', 'pop', 2.55, 0.1, 45),
    sfx('Chip Pop 2', 'pop', 2.7, 0.1, 40),
    sfx('Suggestion In', 'swish', 2.85, 0.25, 40),
    sfx('Ring Tick', 'click', 3.6, 0.1, 45),
    sfx('Pull Back', 'whoosh', 4.2, 0.5, 55),
    sfx('Page Switch', 'click', 4.95, 0.1, 50),
    sfx('Push Through', 'riser', 5.3, 1.4, 45),
    sfx('Updates Hit', 'impact', 6.65, 0.7, 55),
    sfx('Updates Chime', 'chime', 7.05, 0.9, 40),
    sfx('Updates Out', 'whoosh', 8.6, 0.5, 45),
    sfx('Question Typing', 'typing', 9.3, 0.95, 42),
    sfx('Send', 'swish', 10.35, 0.25, 50),
    sfx('AI Appears', 'pop', 10.9, 0.1, 50),
    sfx('Answer Chime', 'chime', 11.9, 0.9, 40),
    sfx('Carousel In', 'whoosh', 13.4, 0.5, 45),
    sfx('Carousel Spin', 'swish', 14.05, 0.25, 40),
    sfx('Wipe Riser', 'riser', 14.55, 1.4, 50),
    sfx('Star Impact', 'impact', 15.95, 0.7, 60),
    sfx('End Shimmer', 'shimmer', 16.55, 1.1, 55),
  ];

  return stack(
    // back → front
    horizon,
    ...context,
    ...titleLines,
    dash,
    ...dashLayers,
    ...page1,
    ...page2,
    ask,
    ...chips,
    ...floating,
    star,
    logoWord,
    ...updates,
    orbit,
    ...icons,
    ...chatGrid,
    qRig,
    ...chatQ,
    ...chatA,
    ansRig,
    ...chatAns,
    ...carousel,
    ...endCard,
    wipeStar,
    ...sound
  );
}

export const TEMPLATES: MotionTemplate[] = [
  {
    id: 'nova-ai-product-film',
    name: 'AI Product Film',
    description:
      '20s story with sound design: logo, dashboard reveal with typing prompt, camera pull-back, new-updates orbit, AI chat, feature carousel, star wipe and end card.',
    badge: 'Story',
    duration: FILM_D,
    canvasBg: INK,
    version: 1,
    createLayers: aiProductFilm,
  },
  {
    id: 'nova-saas-launch',
    name: 'SaaS Product Launch',
    description:
      'Calm hero section: staged headline, revenue dashboard with counter, line chart and goal bar, a notification toast and a cursor clicking the CTA.',
    badge: 'Flagship',
    duration: SAAS_D,
    canvasBg: INK,
    version: 2,
    createLayers: saasLaunch,
  },
  {
    id: 'nova-logo-reveal',
    name: 'Logo Reveal',
    description: 'Hairline circle, solid logo mark, wordmark that tracks in and an accent dot — on warm paper.',
    badge: 'Brand',
    duration: LOGO_D,
    canvasBg: PAPER,
    version: 2,
    createLayers: logoReveal,
  },
  {
    id: 'nova-micro-interactions',
    name: 'UI Micro-Interactions',
    description: 'Three quiet UI moments: a tapped toggle, a heartbeat like with a counting total, and an upload that resolves to a check.',
    badge: 'Mini',
    duration: MICRO_D,
    canvasBg: PAPER,
    version: 2,
    createLayers: microInteractions,
  },
  {
    id: 'nova-data-story',
    name: 'Data Story & KPIs',
    description: 'Three counting KPIs and an eight-quarter column chart with a single highlighted bar.',
    badge: 'Data',
    duration: DATA_D,
    canvasBg: INK,
    version: 2,
    createLayers: dataStory,
  },
  {
    id: 'nova-kinetic-promo',
    name: 'Kinetic Brand Promo',
    description: 'Three words in sequence — rise, slide with a motion trail, track in — then a clean sign-off.',
    badge: 'Social',
    duration: PROMO_D,
    canvasBg: INK,
    version: 2,
    createLayers: kineticPromo,
  },
];
