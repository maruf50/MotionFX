export type AnimatableProp =
  | 'x'
  | 'y'
  | 'scaleX'
  | 'scaleY'
  | 'rotation'
  | 'opacity'
  | 'barPercentage'
  | 'branchGrowth'
  | 'followerProgress'
  | 'arrayProgress'
  | 'cardProgress'
  | 'cardFocus'
  | 'pathDrawProgress'
  | 'buttonProgress'
  | 'cursorProgress'
  | 'textProgress'
  | 'filterIntensity'
  | 'graphProgress'
  | 'audioVolume'
  | 'audioPitch'
  | 'loopSpeed'
  | 'loopAmount';

export interface Keyframe {
  time: number; // in seconds
  value: number;
  easing?: EasingType; // optional easing for the segment that starts at this keyframe (overrides layer easing)
}

export type EasingType =
  | 'linear'
  | 'easeOutCubic'
  | 'easeInOutCubic'
  | 'backOut'
  | 'elastic'
  | 'bounce'
  | 'easeInCubic'
  | 'easeInOutSine'
  | 'expoOut'
  | 'expoInOut'
  | 'circOut'
  | 'anticipate'
  | 'steps';

export type ShapeType =
  | 'rect'
  | 'circle'
  | 'star'
  | 'polygon'
  | 'pill'
  | 'custom'
  | 'line'
  | 'bar'
  | 'branching'
  | 'pathFollower'
  | 'array'
  | 'card'
  | 'pathDraw'
  | 'button'
  | 'cursor'
  | 'graph'
  | 'particles'
  | 'timer';

export type TimerMode = 'countdown' | 'countup';
/** 'auto' picks the smallest format that fits the start/end values */
export type TimerFormat = 'auto' | 'ss' | 'mm:ss' | 'hh:mm:ss' | 'dd:hh:mm:ss';
export type TimerStyle = 'plain' | 'cards' | 'flip' | 'ring';
export type TimerDigitAnim = 'none' | 'roll' | 'pop';

export type ParticleMode =
  | 'confetti'
  | 'burst'
  | 'fireworks'
  | 'snow'
  | 'rain'
  | 'bubbles'
  | 'sparkle'
  | 'fireflies'
  | 'starfield'
  | 'smoke';
export type ParticleShape = 'circle' | 'square' | 'star' | 'streak' | 'heart' | 'mixed';

export type LoopBehavior =
  | 'none'
  | 'pulse'
  | 'float'
  | 'spin'
  | 'swing'
  | 'heartbeat'
  | 'bounce'
  | 'shake'
  | 'orbit'
  | 'blink'
  | 'breathe'
  | 'jelly';

export type BarShape = 'horizontal' | 'vertical' | 'radial' | 'pill';
export type BranchCurvature = 'curved' | 'straight' | 'stepped';
export type BranchDirection = 'right' | 'left' | 'up' | 'down' | 'radial';
export type BranchEndShape = 'circle' | 'dot' | 'arrow' | 'square' | 'none';
export type FollowerType = 'circle' | 'star' | 'rect' | 'arrow' | 'emoji' | 'sparkle' | 'image' | 'layer';

// Array Matrix types
export type ArrayItemShape =
  | 'circle'
  | 'square'
  | 'rounded'
  | 'star'
  | 'dot'
  | 'emoji'
  | 'ring'
  | 'triangle'
  | 'diamond'
  | 'hexagon';

export type ArrayAnimType = 'pop' | 'fade' | 'drop' | 'wave' | 'ripple' | 'snake';
export type ArrayElementKind = 'shape' | 'text' | 'image' | 'icon';

export interface ArrayElementItem {
  id: string;
  kind: ArrayElementKind;
  shape?: ArrayItemShape;
  color?: string;
  borderColor?: string;
  borderWidth?: number;
  sizeRatio?: number;
  text?: string;
  textColor?: string;
  fontSize?: number;
  icon?: string;
  iconColor?: string;
  imageSrc?: string;
}

// Card Stack types
export type CardAnimType =
  | 'circularArray'
  | 'linearArray'
  | 'fallingStack'
  | 'stackSpread'
  | 'queue'
  | 'stack'
  | 'fan'
  | 'swipe'
  | 'stackShift'
  | 'cascade'
  | 'flip'
  | 'float'
  | 'scrollHorizontal'
  | 'scrollVertical'
  | 'coverflow'
  | 'dealOut'
  | 'shuffle'
  | 'grid';

export type CardShape =
  | 'squircle'
  | 'rounded'
  | 'rect'
  | 'circle'
  | 'pill'
  | 'triangle'
  | 'star'
  | 'hexagon'
  | 'chamfer'
  | 'glass';

export type CardImageMask =
  | 'none'
  | 'circle'
  | 'rect'
  | 'triangle'
  | 'star'
  | 'hexagon'
  | 'squircle';

export interface CardItem {
  id: string;
  title?: string;
  subtitle?: string;
  badge?: string;
  imageSrc?: string;
  imageMask?: CardImageMask;
  shape?: CardShape;
  color?: string;
  gradientEnd?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  /** Show another scene layer inside this card (rendered live, animated with the timeline) */
  sourceLayerId?: string;
  sourceFit?: 'contain' | 'cover' | 'none';
  sourceScale?: number; // extra zoom (0.2 to 4, default 1)
  sourceOffsetX?: number; // px nudge inside the card
  sourceOffsetY?: number;
}

// Path Draw types
export type PathDrawType = 'arc' | 'wave' | 'spiral' | 'infinity' | 'straight' | 'custom';
export type PathDrawTextAnim = 'reveal' | 'travel' | 'wave' | 'typewriter' | 'none';
export type PathAnimStyle = 'writeOn' | 'laserBeam' | 'dashFlow' | 'pulseGlow' | 'dualDraw';

// Button types
export type ButtonStyle =
  | 'pill'
  | 'rounded'
  | 'rect'
  | 'chamfer'
  | 'gradient'
  | 'outline'
  | 'glass'
  | 'floating'
  | 'toggle';
export type ButtonAnimation = 'pulseGlow' | 'shimmer' | 'clickPress' | 'bounce' | 'ripple' | 'toggleSwitch';
export type ButtonIcon =
  | 'arrow'
  | 'check'
  | 'sparkle'
  | 'plus'
  | 'play'
  | 'heart'
  | 'bell'
  | 'star'
  | 'download'
  | 'external'
  | 'cart'
  | 'customEmoji'
  | 'none';
export type ButtonIconPosition = 'left' | 'right' | 'iconOnly';

// Cursor types
export type CursorType =
  | 'triangle'
  | 'pointer'
  | 'image'
  | 'hand'
  | 'crosshair'
  | 'beam'
  | 'glowDot';
export type CursorPathMode = 'linear' | 'orbit' | 'customPath' | 'float';
export type CursorClickAnim = 'ripple' | 'press' | 'burst' | 'none';

export interface PathPoint {
  x: number;
  y: number;
  cp1x?: number;
  cp1y?: number;
  cp2x?: number;
  cp2y?: number;
}

export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'none';

export type TextEffect =
  | 'none'
  | 'typewriter'
  | 'morph'
  | 'wave'
  | 'cascade'
  | 'neonPulse'
  | 'fadeUp'
  | 'tracking'
  | 'flicker'
  | 'scaleIn'
  | 'counter';

export type TextAlign = 'left' | 'center' | 'right';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'lighter';

export type LayerFilterType =
  | 'none'
  | 'blur'
  | 'glow'
  | 'wave'
  | 'blackAndWhite'
  | 'glitch'
  | 'noise'
  | 'shatter'
  | 'wobble'
  | 'dropShadow'
  | 'colorAdjust'
  | 'pixelate'
  | 'rgbSplit'
  | 'sepia'
  | 'invert'
  | 'hueCycle'
  | 'strobe'
  | 'shine'
  | 'longShadow'
  | 'outline';

export interface LayerFilterItem {
  id: string;
  type: LayerFilterType;
  enabled: boolean;
  intensity: number; // 0 to 100%
  // Specific filter parameters
  blurRadius?: number; // 1 to 60px
  glowColor?: string;
  glowRadius?: number; // 5 to 60px
  waveFrequency?: number; // 1 to 20
  waveAmplitude?: number; // 2 to 50
  waveSpeed?: number; // 1 to 15
  bwContrast?: number; // 50 to 200%
  glitchAmount?: number; // 2 to 40
  glitchSlices?: number; // 3 to 20
  glitchSpeed?: number; // 1 to 30
  noiseDensity?: number; // 10 to 100
  noiseColor?: boolean;
  shatterPieces?: number; // 4 to 36
  shatterSpread?: number; // 10 to 200
  wobbleAmount?: number; // 2 to 30
  wobbleSpeed?: number; // 1 to 20
  // Extended params for existing filters
  glowStrength?: number; // 1 to 3 bloom passes
  waveDirection?: 'horizontal' | 'vertical';
  bwBrightness?: number; // 50 to 200%
  glitchRgb?: boolean; // chromatic RGB channel split while glitching
  noiseSize?: number; // 1 to 6 grain size
  noiseAnimated?: boolean; // re-seed grain each frame (default true)
  shatterRotation?: number; // 0 to 100 shard spin amount
  // Drop Shadow
  shadowColor?: string;
  shadowOffsetX?: number; // -80 to 80
  shadowOffsetY?: number; // -80 to 80
  shadowBlur?: number; // 0 to 60
  // Color Adjust
  adjBrightness?: number; // 0 to 200%
  adjContrast?: number; // 0 to 200%
  adjSaturation?: number; // 0 to 300%
  adjHue?: number; // -180 to 180 deg
  // Pixelate
  pixelSize?: number; // 2 to 40
  // RGB Split
  splitAmount?: number; // 1 to 40 px
  splitAngle?: number; // 0 to 360 deg
  splitAnimated?: boolean;
  // Hue Cycle
  hueSpeed?: number; // degrees per second / 10 (1-30)
  // Strobe
  strobeRate?: number; // flashes per second (1-20)
  strobeMinOpacity?: number; // 0 to 100
  // Shine (light sweep)
  shineColor?: string;
  shineWidth?: number; // 10 to 200 px
  shineAngle?: number; // -80 to 80 deg
  shineInterval?: number; // seconds between sweeps (0.5 to 6)
  // Long Shadow
  longShadowColor?: string;
  longShadowLength?: number; // 4 to 200 px
  longShadowAngle?: number; // 0 to 360 deg
  longShadowFade?: boolean;
  // Outline
  outlineColor?: string;
  outlineWidth?: number; // 1 to 20 px
}

export type GraphType = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'combo';

export interface GraphDataItem {
  id: string;
  label: string;
  value: number;
  color?: string;
  secondaryValue?: number; // for Combo chart line overlay
}

export type SoundEffectType =
  | 'whoosh'
  | 'click'
  | 'jump'
  | 'fade'
  | 'grow'
  | 'pop'
  | 'chime'
  | 'impact'
  | 'laser'
  | 'swish'
  | 'ambientBed'
  | 'typing'
  | 'shimmer'
  | 'riser';

export type AudioLayerType = 'sfx' | 'music' | 'custom';

export type LayerType = 'shape' | 'text' | 'image' | 'group' | 'audio' | 'video';

export type VideoFit = 'cover' | 'contain' | 'fill';

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  shapeType?: ShapeType;
  visible: boolean;
  locked?: boolean;
  width: number;
  height: number;
  sides?: number; // for star and polygon
  fill: string;
  fillAlpha?: number; // 0 to 100
  stroke: string;
  strokeAlpha?: number; // 0 to 100
  borderWidth: number;
  borderRadius: number; // for rounded borders
  borderStyle: BorderStyle; // solid, dashed, dotted
  animateDash: boolean; // marching ants flow
  easing: EasingType;
  // Parenting & Grouping hierarchy
  parentId?: string | null;
  groupId?: string | null;
  groupName?: string;
  isGroup?: boolean;
  expanded?: boolean;
  // Custom vector path
  pathData?: string;
  pathClosed?: boolean;
  // Text specific
  text?: string;
  morphTarget?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string | number;
  fontStyle?: 'normal' | 'italic';
  textEffect?: TextEffect;
  textProgress?: number; // 0 to 100% keyframable animation progress
  textSpeed?: number; // Animation speed multiplier (0.25x to 5x, defaults to 1.0)
  textAlign?: TextAlign; // multi-line alignment (defaults to center)
  letterSpacing?: number; // px, -10 to 60
  lineHeight?: number; // multiplier, 0.8 to 3 (defaults to 1.25)
  textUppercase?: boolean;
  textShadowColor?: string;
  textShadowBlur?: number; // 0 to 60
  textShadowOffsetX?: number;
  textShadowOffsetY?: number;
  textStagger?: number; // per-letter stagger amount 0.1 to 1.5 (defaults 0.7)
  counterFrom?: number;
  counterTo?: number;
  counterDecimals?: number;
  counterPrefix?: string;
  counterSuffix?: string;
  counterSeparator?: boolean; // thousands separator
  // Audio / Music / SFX specific
  soundEffect?: SoundEffectType;
  audioType?: AudioLayerType;
  audioVolume?: number; // 0 to 100, defaults to 80
  audioPitch?: number; // 0.5 to 2.0, defaults to 1.0
  audioLoop?: boolean;
  audioMuted?: boolean;
  audioCustomUrl?: string;
  audioCustomName?: string;
  audioDuration?: number;
  // Video clip (the file itself lives in IndexedDB, see modules/assets/videoStore)
  videoAssetId?: string;
  videoName?: string;
  videoDuration?: number; // source clip length in seconds
  videoNaturalWidth?: number;
  videoNaturalHeight?: number;
  videoTrimStart?: number; // seconds into the source where the layer starts playing
  videoSpeed?: number; // playback rate 0.25 to 4 (default 1)
  videoLoop?: boolean; // loop the clip if the layer is longer than the source
  videoMuted?: boolean;
  videoVolume?: number; // 0 to 100 (default 100)
  videoFit?: VideoFit; // how the frame fills the layer box (default 'cover')
  // Image / PNG / Sticker specific
  imageSrc?: string | null;
  isSticker?: boolean;
  stickerId?: string;
  // Bar shape properties
  barPercentage?: number; // 0 to 100
  barShape?: BarShape;
  barTrackColor?: string;
  barFillColor?: string;
  barShowLabel?: boolean;
  barLabelColor?: string;
  barFontSize?: number;
  barThickness?: number;
  barAnimated?: boolean;
  // Branching shape properties
  branchCount?: number;
  branchLength?: number;
  branchSpread?: number;
  branchPosition?: number;
  branchTrunkLength?: number;
  branchCurvature?: BranchCurvature;
  branchDirection?: BranchDirection;
  branchEndShape?: BranchEndShape;
  branchEndSize?: number;
  branchEndpoints?: Array<{ x: number; y: number }>;
  branchAnimated?: boolean;
  branchAnimDuration?: number;
  branchAnimLoop?: 'loop' | 'pingpong' | 'once';
  branchGrowth?: number; // 0 to 100 (percentage)
  branchStagger?: boolean;
  branchGrowTrunk?: boolean;
  branchAnimateCount?: boolean;
  branchAnimateLength?: boolean;
  // Move Along Path (Path Follower) properties
  pathPoints?: PathPoint[];
  followerCount?: number;
  followerType?: FollowerType;
  followerEmoji?: string;
  followerImageSrc?: string | null;
  /** followerType 'layer': scene layers drawn as the moving items, cycled in order (item 1 = first id, …) */
  followerLayerIds?: string[];
  /** 'size' scales each layer so its longest side equals followerSize; 'original' keeps its own size */
  followerLayerFit?: 'size' | 'original';
  /** extra rotation (degrees) applied to layer items, to fix layers that face the wrong way */
  followerLayerRotation?: number;
  /** mirror layer items horizontally / vertically */
  followerLayerFlipX?: boolean;
  followerLayerFlipY?: boolean;
  followerSize?: number;
  followerColor?: string;
  followerSpeed?: number; // seconds per cycle
  followerSpacing?: number; // stagger / spacing 0 - 1
  followerFadeStart?: number; // 0.0 - 1.0 (where fade out starts, e.g. 0.70)
  followerFadeIn?: boolean;
  followerScaleDown?: boolean;
  followerOrientToPath?: boolean;
  showPathTrack?: boolean;
  pathTrackColor?: string;
  pathTrackWidth?: number;
  pathTrackDashed?: boolean;
  isPenEditing?: boolean;
  followerProgress?: number; // 0 to 100 (for keyframing path follower)

  // 1. Array Matrix Animation properties
  arrayRows?: number;
  arrayCols?: number;
  arrayGap?: number;
  arrayShape?: ArrayItemShape;
  arrayItemSize?: number;
  arrayCustomEmoji?: string;
  arrayAnimType?: ArrayAnimType;
  arrayAnimDuration?: number;
  arrayAnimStagger?: number;
  arrayAnimLoop?: 'loop' | 'pingpong' | 'once';
  arrayRandomColor?: boolean;
  arrayProgress?: number; // 0 to 100
  arrayElements?: ArrayElementItem[];
  arrayElementSpawnMode?: 'cycle' | 'random';
  arrayItemBorderColor?: string;
  arrayItemBorderWidth?: number;
  arrayRandomSize?: boolean;
  arraySizeVariance?: number; // 0.1 to 0.8 (default ~0.35)
  arrayRandomRotation?: boolean;
  arrayItemRotation?: number;

  // 2. Card Stack Animation properties
  cardCount?: number;
  cardTitle?: string;
  cardSubtitle?: string;
  cardBadge?: string;
  cardImageSrc?: string | null;
  cardImageMask?: CardImageMask;
  cardShowContent?: boolean;
  cardColor?: string;
  cardGradientEnd?: string;
  cardShape?: CardShape;
  cardBorderRadius?: number;
  cardBorderWidth?: number;
  cardBorderColor?: string;
  cardBorderStyle?: BorderStyle;
  cardAnimType?: CardAnimType;
  cardAnimDuration?: number;
  cardSpread?: number;
  cardAnimLoop?: 'loop' | 'pingpong' | 'once';
  cardItems?: CardItem[];
  cardProgress?: number; // 0 to 100 (for keyframing card stack motion)
  // Scroll / Coverflow focus (1-based, keyframable via 'cardFocus'; fractional values sit between cards)
  cardFocus?: number;
  cardScrollGap?: number; // px between cards (default 24)
  cardSideOpacity?: number; // 0..1 opacity of the immediate neighbours (default 0.45)
  cardSideScale?: number; // 0.3..1 scale of the immediate neighbours (default 0.86)
  cardSideBlur?: number; // px blur per step away from focus (default 0)
  cardSideTilt?: number; // 0..60 perspective tilt for side cards (coverflow, default 35)
  cardVisibleRange?: number; // how many cards each side stay visible (default 2.5)
  cardWrap?: boolean; // endless loop: distances wrap around the deck
  cardAutoScroll?: boolean; // without keyframes, step through cards over the anim duration
  cardShadow?: boolean; // soft drop shadow under each card (default true)

  // 3. Path Draw & Text on Path properties
  pathDrawType?: PathDrawType;
  pathDrawStrokeWidth?: number;
  pathDrawColor?: string;
  pathDrawDashed?: boolean;
  pathDrawArrow?: boolean;
  pathDrawProgress?: number; // 0 to 100
  pathDrawAnimated?: boolean;
  pathDrawDuration?: number;
  pathDrawLoop?: 'once' | 'loop' | 'pingpong';
  pathDrawText?: string;
  pathDrawTextFontSize?: number;
  pathDrawTextColor?: string;
  pathDrawTextOffset?: number;
  pathDrawTextAnimation?: PathDrawTextAnim;
  pathAnimStyle?: PathAnimStyle;

  // 4. Interactive Button properties
  btnStyle?: ButtonStyle;
  btnText?: string;
  btnSubtext?: string;
  btnHideText?: boolean;
  btnFontSize?: number;
  btnFontFamily?: string;
  btnFontWeight?: string | number;
  btnSubtextSize?: number;
  btnIcon?: ButtonIcon;
  btnIconPosition?: ButtonIconPosition;
  btnCustomEmoji?: string;
  btnState?: 'on' | 'off';
  btnColor?: string;
  btnOnColor?: string;
  btnOffColor?: string;
  btnKnobColor?: string;
  btnGradientEnd?: string;
  btnTextColor?: string;
  btnSubtextColor?: string;
  btnBorderRadius?: number;
  btnBorderWidth?: number;
  btnBorderColor?: string;
  btnGlow?: boolean;
  btnGlowColor?: string;
  btnAnimation?: ButtonAnimation;
  btnAnimSpeed?: number;
  buttonProgress?: number; // 0 to 100

  // 5. Cursor Motion properties
  cursorType?: CursorType;
  cursorColor?: string;
  cursorSize?: number;
  cursorImage?: string | null; // Data URL or Image URL for custom transparent image cursor
  cursorImageHotspotX?: number; // 0 to 1, default 0 (top-left)
  cursorImageHotspotY?: number; // 0 to 1, default 0 (top-left)
  cursorClickDuration?: number; // duration of click animation in seconds (defaults to 0.35s)
  cursorClickScale?: number; // scale factor on/after clicking (defaults to 0.8x)
  cursorPathMode?: CursorPathMode;
  cursorStartPos?: { x: number; y: number };
  cursorEndPos?: { x: number; y: number };
  cursorPathDuration?: number;
  cursorClickAnim?: CursorClickAnim;
  cursorClickInterval?: number;
  cursorClickTimes?: string;
  cursorBlinking?: boolean;
  cursorBlinkRate?: number;
  cursorTrail?: boolean;
  cursorOrientToMotion?: boolean;
  showCursorPath?: boolean;
  cursorPathColor?: string;
  cursorProgress?: number; // 0 to 100

  // Base transform properties (used when keyframes are empty)
  x?: number;
  y?: number;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  opacity?: number;
  // Appearance & procedural motion (universal)
  blendMode?: BlendMode;
  wiggleEnabled?: boolean;
  wiggleAmount?: number; // position wiggle in px (0 to 200)
  wiggleRotation?: number; // rotation wiggle in degrees (0 to 90)
  wiggleScale?: number; // scale wiggle in % (0 to 50)
  wiggleFrequency?: number; // wiggles per second (0.1 to 12)
  wiggleSeed?: number;
  labelColor?: string; // timeline / layer stack color tag
  // Looping procedural behaviour (pulse, float, spin...) applied on top of keyframes
  loopBehavior?: LoopBehavior;
  loopSpeed?: number; // cycles per second (0.1 to 6), keyframable via 'loopSpeed'
  loopAmount?: number; // strength 0 to 300 (%), negative = reverse direction (spin / orbit); keyframable via 'loopAmount'
  // Motion trail / echo (draws delayed copies of the layer)
  echoEnabled?: boolean;
  echoCount?: number; // 1 to 12
  echoDelay?: number; // seconds between echoes (0.01 to 0.4)
  echoFalloff?: number; // opacity multiplier per echo (0.2 to 0.95)
  // Particle system
  particleMode?: ParticleMode;
  particleShape?: ParticleShape;
  particleCount?: number; // 5 to 400
  particleColors?: string[];
  particleSize?: number; // px
  particleSizeVariance?: number; // 0 to 1
  particleSpeed?: number; // multiplier 0.1 to 5
  particleGravity?: number; // -2 to 3
  particleSpread?: number; // emission cone in degrees (10 to 360)
  particleLifetime?: number; // seconds per particle (0.3 to 8)
  particleLoop?: boolean; // repeat bursts
  particleInterval?: number; // seconds between bursts when looping
  particleSpin?: boolean;
  particleFade?: boolean;
  particleGlow?: boolean;
  particleSeed?: number;
  particleShowArea?: boolean;
  // Timer / countdown (shapeType 'timer'); also uses fontFamily / fontWeight
  timerMode?: TimerMode;
  timerStart?: number; // seconds shown when the layer starts
  timerEnd?: number; // seconds where it stops (count-up: 0 or below start = no limit)
  timerSpeed?: number; // timer seconds per real second (0.1 to 100)
  timerFormat?: TimerFormat;
  timerShowMs?: boolean; // hundredths of a second
  timerStyle?: TimerStyle;
  timerDigitAnim?: TimerDigitAnim; // how digits change (plain, cards and ring styles)
  timerShowLabels?: boolean; // DAYS / HRS / MIN / SEC under the digits
  timerFontSize?: number; // digit height in px
  timerColor?: string; // digits
  timerLabelColor?: string;
  timerCardColor?: string; // card / flip panel background
  timerRingColor?: string; // ring progress
  timerTrackColor?: string; // ring track
  timerRingThickness?: number; // px
  timerWarnAt?: number; // seconds left (countdown) when digits switch to the warning colour; 0 = off
  timerWarnColor?: string;
  timerEndBlink?: boolean; // blink once the timer reaches its end
  // Timeline in/out range (After Effects style layer bar & trimming)
  startTime?: number; // in seconds, defaults to 0
  endTime?: number;   // in seconds, defaults to composition duration
  // Top-level Layer Transitions (Fade In/Out & Scale In/Out - applied on top level without modifying normal keyframes)
  fadeInOut?: boolean;
  fadeEasing?: EasingType; // optional easing override for fade/scale transitions
  slideInOut?: boolean;
  slideDirection?: 'left' | 'right' | 'up' | 'down';
  slideDistance?: number; // px (defaults 120)
  slideDuration?: number; // seconds (defaults 0.5)
  slideInOnly?: boolean;
  slideOutOnly?: boolean;
  fadeDuration?: number; // in seconds (defaults to 0.5s or half of layer duration)
  fadeInOnly?: boolean;
  fadeOutOnly?: boolean;
  scaleInOut?: boolean;
  scaleDuration?: number; // in seconds (defaults to 0.5s or half of layer duration)
  scaleStartValue?: number; // starting scale factor (defaults to 0)
  scaleInOnly?: boolean;
  scaleOutOnly?: boolean;
  // Top-level Layer Filters (Glow, Wave, Black & White, Glitch, Noise, Shatter, Wobble, Blur)
  filters?: LayerFilterItem[]; // Stack of multiple FX filters applied in sequence
  fxMix?: number; // 0 to 100 master mix for the whole FX stack (overridden by filterIntensity keyframes)
  filterType?: LayerFilterType;
  filterIntensity?: number; // 0 to 100% (keyframable via 'filterIntensity')
  // Blur properties
  filterBlurRadius?: number; // 1 to 60px
  // Glow properties
  filterGlowColor?: string;
  filterGlowRadius?: number; // 5 to 60px
  // Wave properties
  filterWaveFrequency?: number; // 1 to 20
  filterWaveAmplitude?: number; // 2 to 50
  filterWaveSpeed?: number; // 1 to 15
  // Black and White properties
  filterBwContrast?: number; // 50 to 200%
  // Glitch properties
  filterGlitchAmount?: number; // 2 to 40
  filterGlitchSlices?: number; // 3 to 20
  filterGlitchSpeed?: number; // 1 to 30
  // Noise properties
  filterNoiseDensity?: number; // 10 to 100
  filterNoiseColor?: boolean;
  // Shatter properties
  filterShatterPieces?: number; // 4 to 36
  filterShatterSpread?: number; // 10 to 200
  // Wobble properties
  filterWobbleSpeed?: number; // 1 to 20
  filterWobbleAmount?: number; // 2 to 30
  // Graph Shape & Motion properties
  graphShowCard?: boolean; // Toggle background card shape and border frame
  graphType?: GraphType; // 'column' | 'bar' | 'line' | 'area' | 'pie' | 'combo'
  graphData?: GraphDataItem[];
  graphProgress?: number; // 0 to 100% (keyframable via 'graphProgress')
  graphShowLabels?: boolean;
  graphShowValues?: boolean;
  graphShowGrid?: boolean;
  graphShowAxes?: boolean;
  graphLineCurvature?: 'straight' | 'smooth' | 'step';
  graphLineWidth?: number;
  graphBarRadius?: number;
  graphDonutHole?: number; // 0 to 80% (inner cutout radius for Pie -> Donut)
  graphShowLegend?: boolean;
  graphShowDots?: boolean;
  graphDotSize?: number;
  graphGridColor?: string;
  graphAxisColor?: string;
  graphTextColor?: string;
  graphBarSpacing?: number;
  graphFontScale?: number; // label/value text size multiplier (0.5 to 2.5)
  cardFontScale?: number; // card title/subtitle/badge size multiplier (0.5 to 2.5)
  /**
   * Multiplier for a renderer's built-in pixel sizes (paddings, label offsets, minimum font sizes…).
   * Resolution changes scale it with the layer so the layer looks identical at any size. Default 1.
   */
  unitScale?: number;
  // Animatable tracks
  keyframes: Partial<Record<AnimatableProp, Keyframe[]>>;
}

export interface TransformState {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  opacity: number;
}

export interface SelectedKeyframeRef {
  layerId: string;
  prop: AnimatableProp;
  index: number;
}

export interface MotionTemplate {
  id: string;
  name: string;
  description: string;
  badge?: string;
  duration: number;
  canvasBg: string;
  /** Bump when a template's design changes so stale saved copies are not reused */
  version?: number;
  createLayers: () => Layer[];
}

export interface ExportProgress {
  isExporting: boolean;
  progress: number;
  currentSec: number;
  totalSec: number;
  fps?: number;
}

export interface CanvasResolution {
  width: number;
  height: number;
  /**
   * Size of the area (centred in the canvas) that holds the scene as it was framed before an aspect-ratio
   * change. Resolution changes fit this area, so switching back to the original aspect restores the original
   * size instead of shrinking the scene again. Absent: the whole canvas.
   */
  sceneFrame?: { width: number; height: number };
}

export interface Composition {
  id: string;
  name: string;
  layers: Layer[];
  duration: number;
  canvasBg: string;
  resolution?: CanvasResolution;
  templateId?: string;
  templateVersion?: number;
  createdAt?: number;
}

export interface MotionFXProjectFile {
  format: 'motionfx-animation';
  version: '1.0';
  exportedAt: string;
  projectName: string;
  canvasResolution: CanvasResolution;
  duration: number;
  fps: number;
  canvasBg: string;
  layers: Layer[];
  compositions?: Composition[];
  activeCompositionId?: string;
  metadata?: {
    app: string;
    totalLayers: number;
    totalKeyframes: number;
  };
  /** Embedded media so a saved project opens with its videos on any machine */
  assets?: {
    videos?: Record<string, { name: string; type: string; dataUrl: string }>;
  };
}
