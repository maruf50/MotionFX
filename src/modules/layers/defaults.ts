import { Layer, ShapeType } from '@/types/motion';
import { uid } from '@/modules/keyframes/evaluator';
import { DEFAULT_PATH_POINTS } from '@/modules/renderers/pathFollower';

export interface ShapeLayerInit {
  /** used for default layer names (e.g. "Rect 3") */
  index: number;
  color: string;
  x: number;
  y: number;
}

/**
 * Default shape layer exactly as the editor's "add shape" creates it,
 * authored at the 800×450 design size (callers scale it to the active resolution).
 */
export function createShapeLayer(shapeType: ShapeType, { index, color, x, y }: ShapeLayerInit): Layer {
  let baseW = 130;
  let baseH = 130;
  let baseBorderW = 3;
  let baseRadius = 8;
  let layerName = `${shapeType.charAt(0).toUpperCase() + shapeType.slice(1)} ${index + 1}`;

  if (shapeType === 'line') {
    baseW = 220;
    baseH = 24;
    baseBorderW = 4;
    baseRadius = 0;
  } else if (shapeType === 'rect') {
    baseW = 160;
    baseH = 120;
    baseRadius = 24;
  } else if (shapeType === 'pill') {
    baseW = 180;
    baseH = 90;
  } else if (shapeType === 'bar') {
    baseW = 340;
    baseH = 48;
    baseRadius = 14;
    baseBorderW = 2;
    layerName = `Progress Bar ${index + 1}`;
  } else if (shapeType === 'branching') {
    baseW = 260;
    baseH = 160;
    baseBorderW = 3;
    layerName = `Branching Tree ${index + 1}`;
  } else if (shapeType === 'pathFollower') {
    baseW = 340;
    baseH = 160;
    baseBorderW = 2;
    layerName = `Move Along Path ${index + 1}`;
  } else if (shapeType === 'array') {
    baseW = 240;
    baseH = 190;
    baseBorderW = 2;
    layerName = `Array Matrix ${index + 1}`;
  } else if (shapeType === 'card') {
    baseW = 260;
    baseH = 170;
    baseBorderW = 2;
    layerName = `Card Stack ${index + 1}`;
  } else if (shapeType === 'pathDraw') {
    baseW = 320;
    baseH = 140;
    baseBorderW = 3;
    layerName = `Path Draw ${index + 1}`;
  } else if (shapeType === 'button') {
    baseW = 210;
    baseH = 58;
    baseBorderW = 1;
    layerName = `Motion Button ${index + 1}`;
  } else if (shapeType === 'cursor') {
    baseW = 160;
    baseH = 120;
    baseBorderW = 1;
    layerName = `Motion Cursor ${index + 1}`;
  } else if (shapeType === 'graph') {
    baseW = 380;
    baseH = 250;
    baseBorderW = 1;
    baseRadius = 12;
    layerName = `Graph & Chart ${index + 1}`;
  } else if (shapeType === 'particles') {
    baseW = 420;
    baseH = 260;
    baseBorderW = 0;
    layerName = `Particles ${index + 1}`;
  } else if (shapeType === 'timer') {
    baseW = 240;
    baseH = 90;
    baseBorderW = 0;
    baseRadius = 12;
    layerName = `Timer ${index + 1}`;
  } else if (shapeType === 'custom') {
    baseW = 200;
    baseH = 160;
    baseBorderW = 2;
    layerName = `Custom Pen Shape ${index + 1}`;
  }

  return {
    id: uid(`shape_${shapeType}`),
    name: layerName,
    type: 'shape',
    shapeType,
    visible: true,
    // Authored at the 800x450 design size; scaleLayerToResolution() below adapts every metric
    width: baseW,
    height: baseH,
    sides: shapeType === 'star' ? 5 : shapeType === 'polygon' ? 6 : undefined,
    fill:
      shapeType === 'line' || shapeType === 'graph'
        ? 'transparent'
        : shapeType === 'card'
          ? color
          : color,
    stroke:
      shapeType === 'line'
        ? color
        : shapeType === 'bar' || shapeType === 'graph'
          ? 'transparent'
          : shapeType === 'branching'
            ? color
            : shapeType === 'card'
              ? 'rgba(255, 255, 255, 0.25)'
              : '#ffffff',
    borderWidth:
      shapeType === 'graph'
        ? 0
        : shapeType === 'card'
          ? 2
          : baseBorderW,
    borderRadius: baseRadius,
    borderStyle: 'solid',
    animateDash: false,
    easing: 'easeOutCubic',
    // Bar defaults
    barPercentage: shapeType === 'bar' ? 75 : undefined,
    barShape: shapeType === 'bar' ? 'horizontal' : undefined,
    barTrackColor: shapeType === 'bar' ? 'rgba(255, 255, 255, 0.12)' : undefined,
    barFillColor: shapeType === 'bar' ? color : undefined,
    barShowLabel: shapeType === 'bar' ? true : undefined,
    barLabelColor: shapeType === 'bar' ? '#ffffff' : undefined,
    barFontSize: shapeType === 'bar' ? 17 : undefined,
    barThickness: shapeType === 'bar' ? 18 : undefined,
    // Branching defaults
    branchCount: shapeType === 'branching' ? 4 : undefined,
    branchLength: shapeType === 'branching' ? 130 : undefined,
    branchSpread: shapeType === 'branching' ? 130 : undefined,
    branchPosition: shapeType === 'branching' ? 0 : undefined,
    branchTrunkLength: shapeType === 'branching' ? 50 : undefined,
    branchCurvature: shapeType === 'branching' ? 'curved' : undefined,
    branchDirection: shapeType === 'branching' ? 'right' : undefined,
    branchEndShape: shapeType === 'branching' ? 'circle' : undefined,
    branchEndSize: shapeType === 'branching' ? 8 : undefined,
    branchAnimated: shapeType === 'branching' ? true : undefined,
    branchAnimDuration: shapeType === 'branching' ? 2.5 : undefined,
    branchAnimLoop: shapeType === 'branching' ? 'loop' : undefined,
    // Path Follower, Path Curve & Pen Custom Shape defaults
    pathPoints: (shapeType === 'pathFollower' || shapeType === 'pathDraw' || shapeType === 'cursor')
      ? DEFAULT_PATH_POINTS.map((p) => ({ ...p }))
      : shapeType === 'custom'
        ? [
          { x: -50, y: 35 },
          { x: 0, y: -45, cp1x: -30, cp1y: -45, cp2x: -15, cp2y: -45 },
          { x: 50, y: 35, cp1x: 15, cp1y: -45, cp2x: 30, cp2y: 35 },
        ]
        : undefined,
    pathClosed: shapeType === 'custom' ? true : undefined,
    isPenEditing: shapeType === 'custom' ? true : undefined,
    followerCount: shapeType === 'pathFollower' ? 5 : undefined,
    followerType: shapeType === 'pathFollower' ? 'circle' : undefined,
    followerSize: shapeType === 'pathFollower' ? 24 : undefined,
    followerColor: shapeType === 'pathFollower' ? color : undefined,
    followerSpeed: shapeType === 'pathFollower' ? 3.0 : undefined,
    followerSpacing: shapeType === 'pathFollower' ? 0.14 : undefined,
    followerFadeStart: shapeType === 'pathFollower' ? 0.75 : undefined,
    followerFadeIn: shapeType === 'pathFollower' ? true : undefined,
    followerScaleDown: shapeType === 'pathFollower' ? true : undefined,
    followerOrientToPath: shapeType === 'pathFollower' ? true : undefined,
    showPathTrack: shapeType === 'pathFollower' ? true : undefined,
    pathTrackColor: shapeType === 'pathFollower' ? 'rgba(99, 102, 241, 0.4)' : undefined,
    pathTrackWidth: shapeType === 'pathFollower' ? 2.5 : undefined,
    pathTrackDashed: shapeType === 'pathFollower' ? true : undefined,
    // Array Matrix defaults
    arrayRows: shapeType === 'array' ? 4 : undefined,
    arrayCols: shapeType === 'array' ? 5 : undefined,
    arrayGap: shapeType === 'array' ? 14 : undefined,
    arrayShape: shapeType === 'array' ? 'circle' : undefined,
    arrayItemSize: shapeType === 'array' ? 26 : undefined,
    arrayCustomEmoji: shapeType === 'array' ? '⚡' : undefined,
    arrayAnimType: shapeType === 'array' ? 'pop' : undefined,
    arrayAnimDuration: shapeType === 'array' ? 2.5 : undefined,
    arrayAnimStagger: shapeType === 'array' ? 0.08 : undefined,
    arrayAnimLoop: shapeType === 'array' ? 'loop' : undefined,
    arrayRandomColor: shapeType === 'array' ? true : undefined,
    arrayItemBorderWidth: shapeType === 'array' ? 0 : undefined,
    arrayItemBorderColor: shapeType === 'array' ? '#ffffff' : undefined,
    arrayRandomSize: shapeType === 'array' ? false : undefined,
    arraySizeVariance: shapeType === 'array' ? 0.35 : undefined,
    arrayRandomRotation: shapeType === 'array' ? false : undefined,
    arrayItemRotation: shapeType === 'array' ? 0 : undefined,
    arrayElements: shapeType === 'array' ? [] : undefined,
    arrayElementSpawnMode: shapeType === 'array' ? 'cycle' : undefined,
    // Card Stack defaults
    cardCount: shapeType === 'card' ? 3 : undefined,
    cardTitle: shapeType === 'card' ? '' : undefined,
    cardSubtitle: shapeType === 'card' ? '' : undefined,
    cardBadge: shapeType === 'card' ? '' : undefined,
    cardShape: shapeType === 'card' ? 'squircle' : undefined,
    cardAnimType: shapeType === 'card' ? 'stackSpread' : undefined,
    cardAnimDuration: shapeType === 'card' ? 3.0 : undefined,
    cardSpread: shapeType === 'card' ? 32 : undefined,
    cardBorderRadius: shapeType === 'card' ? 22 : undefined,
    cardBorderWidth: shapeType === 'card' ? 2 : undefined,
    cardBorderColor: shapeType === 'card' ? 'rgba(255, 255, 255, 0.25)' : undefined,
    cardBorderStyle: shapeType === 'card' ? 'solid' : undefined,
    cardColor: shapeType === 'card' ? color : undefined,
    cardGradientEnd: shapeType === 'card' ? '#181826' : undefined,
    cardShowContent: shapeType === 'card' ? false : undefined,
    cardImageMask: shapeType === 'card' ? 'none' : undefined,
    cardProgress: shapeType === 'card' ? 100 : undefined,
    // Path Draw defaults
    pathDrawType: shapeType === 'pathDraw' ? 'wave' : undefined,
    pathDrawStrokeWidth: shapeType === 'pathDraw' ? 5 : undefined,
    pathDrawColor: shapeType === 'pathDraw' ? color : undefined,
    pathDrawDashed: shapeType === 'pathDraw' ? false : undefined,
    pathDrawArrow: shapeType === 'pathDraw' ? true : undefined,
    pathDrawAnimated: shapeType === 'pathDraw' ? true : undefined,
    pathDrawDuration: shapeType === 'pathDraw' ? 2.5 : undefined,
    pathDrawText: shapeType === 'pathDraw' ? 'CREATIVE MOTION' : undefined,
    pathDrawTextFontSize: shapeType === 'pathDraw' ? 20 : undefined,
    pathDrawTextColor: shapeType === 'pathDraw' ? '#ffffff' : undefined,
    pathDrawTextAnimation: shapeType === 'pathDraw' ? 'reveal' : undefined,
    // Button defaults
    btnStyle: shapeType === 'button' ? 'pill' : undefined,
    btnText: shapeType === 'button' ? 'Get Started' : undefined,
    btnFontSize: shapeType === 'button' ? 19 : undefined,
    btnSubtext: shapeType === 'button' ? '' : undefined,
    btnIcon: shapeType === 'button' ? 'arrow' : undefined,
    btnIconPosition: shapeType === 'button' ? 'left' : undefined,
    btnCustomEmoji: shapeType === 'button' ? '🚀' : undefined,
    btnState: shapeType === 'button' ? 'on' : undefined,
    btnColor: shapeType === 'button' ? color : undefined,
    btnOnColor: shapeType === 'button' ? '#10b981' : undefined,
    btnOffColor: shapeType === 'button' ? '#27272a' : undefined,
    btnKnobColor: shapeType === 'button' ? '#ffffff' : undefined,
    btnGradientEnd: shapeType === 'button' ? '#ec4899' : undefined,
    btnTextColor: shapeType === 'button' ? '#ffffff' : undefined,
    btnSubtextColor: shapeType === 'button' ? 'rgba(255, 255, 255, 0.65)' : undefined,
    btnBorderRadius: shapeType === 'button' ? 14 : undefined,
    btnBorderWidth: shapeType === 'button' ? 1 : undefined,
    btnBorderColor: shapeType === 'button' ? 'rgba(255, 255, 255, 0.25)' : undefined,
    btnGlow: shapeType === 'button' ? false : undefined,
    btnGlowColor: shapeType === 'button' ? color : undefined,
    btnAnimation: shapeType === 'button' ? 'pulseGlow' : undefined,
    btnAnimSpeed: shapeType === 'button' ? 1.5 : undefined,
    // Cursor defaults
    cursorType: shapeType === 'cursor' ? 'triangle' : undefined,
    cursorColor: shapeType === 'cursor' ? '#ffffff' : undefined,
    cursorSize: shapeType === 'cursor' ? 34 : undefined,
    cursorClickDuration: shapeType === 'cursor' ? 0.35 : undefined,
    cursorClickScale: shapeType === 'cursor' ? 0.8 : undefined,
    cursorPathMode: shapeType === 'cursor' ? 'customPath' : undefined,
    cursorPathDuration: shapeType === 'cursor' ? 2.5 : undefined,
    cursorClickAnim: shapeType === 'cursor' ? 'ripple' : undefined,
    cursorClickInterval: shapeType === 'cursor' ? 2.0 : undefined,
    cursorClickTimes: shapeType === 'cursor' ? '0.8, 1.8, 2.8' : undefined,
    cursorBlinking: shapeType === 'cursor' ? false : undefined,
    cursorTrail: shapeType === 'cursor' ? false : undefined,
    cursorOrientToMotion: shapeType === 'cursor' ? true : undefined,
    showCursorPath: shapeType === 'cursor' ? true : undefined,
    cursorPathColor: shapeType === 'cursor' ? 'rgba(168, 85, 247, 0.45)' : undefined,
    // Graph defaults
    graphShowCard: shapeType === 'graph' ? false : undefined,
    graphType: shapeType === 'graph' ? 'column' : undefined,
    graphData: shapeType === 'graph' ? [
      { id: '1', label: 'Mon', value: 45, color: '#6366f1', secondaryValue: 20 },
      { id: '2', label: 'Tue', value: 78, color: '#8b5cf6', secondaryValue: 38 },
      { id: '3', label: 'Wed', value: 62, color: '#ec4899', secondaryValue: 52 },
      { id: '4', label: 'Thu', value: 95, color: '#3b82f6', secondaryValue: 68 },
      { id: '5', label: 'Fri', value: 120, color: '#10b981', secondaryValue: 90 },
    ] : undefined,
    graphProgress: shapeType === 'graph' ? 100 : undefined,
    graphShowLabels: shapeType === 'graph' ? true : undefined,
    graphShowValues: shapeType === 'graph' ? true : undefined,
    graphShowGrid: shapeType === 'graph' ? true : undefined,
    graphShowAxes: shapeType === 'graph' ? true : undefined,
    graphLineCurvature: shapeType === 'graph' ? 'smooth' : undefined,
    graphLineWidth: shapeType === 'graph' ? 3 : undefined,
    graphBarRadius: shapeType === 'graph' ? 6 : undefined,
    graphDonutHole: shapeType === 'graph' ? 45 : undefined,
    graphShowDots: shapeType === 'graph' ? true : undefined,
    graphDotSize: shapeType === 'graph' ? 4.5 : undefined,
    graphBarSpacing: shapeType === 'graph' ? 10 : undefined,
    // Particle defaults
    particleMode: shapeType === 'particles' ? 'confetti' : undefined,
    particleShape: shapeType === 'particles' ? 'mixed' : undefined,
    particleCount: shapeType === 'particles' ? 90 : undefined,
    particleColors: shapeType === 'particles' ? ['#a78bfa', '#f472b6', '#38bdf8', '#fbbf24', '#34d399'] : undefined,
    particleSize: shapeType === 'particles' ? 9 : undefined,
    particleSizeVariance: shapeType === 'particles' ? 0.5 : undefined,
    particleSpeed: shapeType === 'particles' ? 1 : undefined,
    particleGravity: shapeType === 'particles' ? 1 : undefined,
    particleSpread: shapeType === 'particles' ? 70 : undefined,
    particleLifetime: shapeType === 'particles' ? 2.4 : undefined,
    particleLoop: shapeType === 'particles' ? true : undefined,
    particleInterval: shapeType === 'particles' ? 2.5 : undefined,
    particleSpin: shapeType === 'particles' ? true : undefined,
    particleFade: shapeType === 'particles' ? true : undefined,
    particleSeed: shapeType === 'particles' ? Math.round(Math.random() * 1000) : undefined,
    ...(shapeType === 'timer'
      ? {
          timerMode: 'countdown' as const,
          timerStart: 10,
          timerEnd: 0,
          timerSpeed: 1,
          timerFormat: 'auto' as const,
          timerShowMs: false,
          timerStyle: 'cards' as const,
          timerDigitAnim: 'roll' as const,
          timerShowLabels: true,
          timerFontSize: 56,
          timerColor: '#ffffff',
          timerLabelColor: 'rgba(255, 255, 255, 0.55)',
          timerCardColor: '#1c1c24',
          timerRingColor: color,
          timerTrackColor: 'rgba(255, 255, 255, 0.12)',
          timerRingThickness: 8,
          timerWarnAt: 3,
          timerWarnColor: '#f43f5e',
          timerEndBlink: true,
          fontFamily: 'Inter',
          fontWeight: 700,
        }
      : {}),
    x,
    y,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    keyframes: {
      x: [],
      y: [],
      scaleX: [],
      scaleY: [],
      rotation: [],
      opacity: [],
      ...(shapeType === 'bar'
        ? {
          barPercentage: [
            { time: 0, value: 0 },
            { time: 2.0, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'branching'
        ? {
          branchGrowth: [
            { time: 0, value: 0 },
            { time: 2.0, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'pathFollower'
        ? {
          followerProgress: [
            { time: 0, value: 0 },
            { time: 2.5, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'array'
        ? {
          arrayProgress: [
            { time: 0, value: 0 },
            { time: 2.0, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'card'
        ? {
          cardProgress: [
            { time: 0, value: 0 },
            { time: 2.0, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'pathDraw'
        ? {
          pathDrawProgress: [
            { time: 0, value: 0 },
            { time: 2.0, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'button'
        ? {
          buttonProgress: [
            { time: 0, value: 0 },
            { time: 1.5, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'cursor'
        ? {
          cursorProgress: [
            { time: 0, value: 0 },
            { time: 2.5, value: 100 },
          ],
        }
        : {}),
      ...(shapeType === 'graph'
        ? {
          graphProgress: [
            { time: 0, value: 0 },
            { time: 2.0, value: 100 },
          ],
        }
        : {}),
    },
  };
}
