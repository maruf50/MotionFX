'use client';

import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react';
import {
  Layer,
  Keyframe,
  ShapeType,
  AnimatableProp,
  EasingType,
  SelectedKeyframeRef,
  ExportProgress,
  TextEffect,
  SoundEffectType,
  CanvasResolution,
  Composition,
} from '@/types/motion';
import {
  SOUND_EFFECTS_CATALOG,
  playSoundEffect,
  playCustomAudio,
} from '@/modules/audio/audioEngine';
import {
  uid,
  getInterpolatedValue,
  getBaseTransformAtTime,
  getLayerWorldTransformAtTime,
  isDescendantOf,
  rebaseLayerTransform,
  setOrUpdateKeyframe,
  removeKeyframeAtIndex,
} from '@/modules/keyframes/evaluator';
import { TEMPLATES } from '@/modules/templates';
import { VideoExporter, type ExportFormat } from '@/modules/export/videoExporter';
import { renderSceneAtTime, renderSingleLayerToCanvas } from '@/modules/renderers/engine';
import { createShapeLayer } from '@/modules/layers/defaults';
import { MOTION_PRESETS, applyPresetToLayer } from '@/modules/presets/motionPresets';
import { STICKER_PRESETS } from '@/modules/assets/stickers';
import {
  buildProjectJSON,
  saveProjectToFile,
  openProjectFromFile,
  exportAnimationJSON,
  embedVideoAssets,
  restoreVideoAssets,
} from '@/modules/storage/projectFileSystem';
import { preloadPopularFonts, loadGoogleFont } from '@/modules/fonts/googleFonts';
import type { BuiltScene } from '@/modules/ai/sceneBuilder';
import { syncVideoLayers, pauseAllVideos } from '@/modules/renderers/video';

/** What the import flow learned about a video file already stored in the asset store. */
export interface VideoImportInfo {
  assetId: string;
  name: string;
  duration: number;
  width: number;
  height: number;
}

interface MotionContextType {
  layers: Layer[];
  selectedLayerId: string | null;
  selectedLayerIds: string[];
  selectedLayer: Layer | null;
  selectedKeyframe: SelectedKeyframeRef | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isLooping: boolean;
  canvasBg: string;
  showGuides: boolean;
  canvasResolution: CanvasResolution;
  isResolutionModalOpen: boolean;
  exportProgress: ExportProgress;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  editingTextLayerId: string | null;
  setEditingTextLayerId: (id: string | null) => void;
  // Canvas Resolution
  setCanvasResolution: (res: CanvasResolution, scaleLayers?: boolean) => void;
  setIsResolutionModalOpen: (open: boolean) => void;
  // Layer creation
  addShape: (shapeType: ShapeType) => void;
  addCustomShape: (
    name: string,
    pathData: string,
    width: number,
    height: number,
    fill?: string,
    stroke?: string
  ) => void;
  addText: (textEffect?: TextEffect) => void;
  addAudio: (soundEffect?: SoundEffectType) => void;
  addImage: (src: string, name?: string, w?: number, h?: number) => void;
  addVideo: (video: VideoImportInfo) => void;
  addSticker: (presetId?: string) => void;
  // Layer management & Multi-selection
  selectLayer: (id: string | null, isMulti?: boolean, isRange?: boolean) => void;
  selectMultipleLayers: (ids: string[]) => void;
  selectAllLayers: () => void;
  clearSelectedLayers: () => void;
  updateLayer: (id: string, updates: Partial<Layer>, skipSnapshot?: boolean) => void;
  deleteLayer: (id: string) => void;
  deleteLayersBatch: (ids: string[]) => void;
  duplicateLayer: (id: string) => void;
  duplicateSelectedLayers: () => void;
  copySelectedLayers: () => number;
  pasteLayers: () => number;
  hasClipboard: boolean;
  nudgeSelectedLayers: (dx: number, dy: number) => void;
  toggleLayerLock: (id: string) => void;
  stepFrame: (direction: 1 | -1) => void;
  applyMotionPreset: (
    layerIds: string[],
    presetId: string,
    opts?: { duration?: number; placement?: 'auto' | 'playhead'; stagger?: number }
  ) => void;
  setKeyframeEasing: (layerId: string, prop: AnimatableProp, index: number, easing: EasingType | undefined) => void;
  reorderLayer: (id: string, direction: 'up' | 'down') => void;
  toggleLayerVisibility: (id: string) => void;
  // Layer timeline trimming, moving & splitting (After Effects style)
  trimLayer: (id: string, startTime: number, endTime: number, skipSnapshot?: boolean) => void;
  moveLayerTime: (id: string, dt: number, skipSnapshot?: boolean) => void;
  splitLayerAtCurrentTime: (layerId?: string) => void;
  trimLayerInToCurrentTime: (layerId?: string) => void;
  trimLayerOutToCurrentTime: (layerId?: string) => void;
  // Top-level Layer Transitions (Fade In/Out & Scale In/Out)
  toggleFadeInOut: (layerId?: string, durationSec?: number) => void;
  toggleScaleInOut: (layerId?: string, durationSec?: number) => void;
  // Parenting & Grouping hierarchy
  setLayerParent: (layerId: string, parentId: string | null) => void;
  /** Parent every layer in childIds to parentId (one undo step). Returns how many were re-parented. */
  parentLayersTo: (childIds: string[], parentId: string) => number;
  createGroup: (name?: string, layerIds?: string[]) => string;
  addLayersToGroup: (groupId: string, layerIds?: string[]) => void;
  removeLayersFromGroup: (layerIds?: string[]) => void;
  ungroupLayer: (groupId: string) => void;
  toggleGroupExpand: (groupId: string) => void;
  // Drag-and-drop layer reordering
  reorderLayersBatch: (sourceIndex: number, targetIndex: number) => void;
  // Auto Keyframe
  isAutoKeyframe: boolean;
  toggleAutoKeyframe: () => void;
  setIsAutoKeyframe: (val: boolean) => void;
  // Keyframes
  setAnimPropValue: (
    layerId: string,
    prop: AnimatableProp,
    value: number,
    skipSnapshot?: boolean
  ) => void;
  toggleKeyframe: (layerId: string, prop: AnimatableProp) => void;
  addStartAndEndKeyframes: (
    layerId: string,
    prop: AnimatableProp,
    startVal?: number,
    endVal?: number,
    durationSec?: number
  ) => void;
  keyAllTransformProps: (layerId: string) => void;
  selectedKeyframes: SelectedKeyframeRef[];
  selectKeyframe: (ref: SelectedKeyframeRef | null, multi?: boolean) => void;
  selectMultipleKeyframes: (refs: SelectedKeyframeRef[]) => void;
  clearSelectedKeyframes: () => void;
  deleteSelectedKeyframe: () => void;
  deleteSelectedKeyframes: () => void;
  deleteAllKeyframes: (layerId: string) => void;
  moveKeyframeTime: (
    layerId: string,
    prop: AnimatableProp,
    index: number,
    newTime: number,
    skipSnapshot?: boolean
  ) => void;
  moveMultipleKeyframes: (
    moves: { layerId: string; prop: AnimatableProp; index: number; newTime: number }[],
    skipSnapshot?: boolean
  ) => void;
  // Transport & playback
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  togglePlay: () => void;
  pausePlay: () => void;
  stopPlay: () => void;
  toggleLoop: () => void;
  seekToStart: () => void;
  setCanvasBg: (c: string) => void;
  setShowGuides: (v: boolean) => void;
  // Snapping
  isSnappingEnabled: boolean;
  setIsSnappingEnabled: (val: boolean) => void;
  toggleSnapping: () => void;
  // Merging & Custom Pen
  mergeSelectedLayers: (layerIds?: string[]) => void;
  addCustomPenShape: () => void;
  // Multi-Composition Management
  compositions: Composition[];
  activeCompositionId: string;
  activeCompositionName: string;
  createBlankComposition: (name?: string) => void;
  switchComposition: (id: string) => void;
  deleteComposition: (id: string) => void;
  renameComposition: (id: string, name: string) => void;
  // Templates & Scene
  loadTemplate: (templateId: string, openInNewComp?: boolean) => void;
  loadGeneratedScene: (scene: BuiltScene) => void;
  importTemplateLayer: (
    templateLayer: Layer,
    atTime?: number,
    atPos?: { x: number; y: number }
  ) => void;
  importTemplateAsGroup: (templateId: string, customGroupName?: string) => void;
  importAllTemplatesAsGroups: () => void;
  clearScene: () => void;
  // Shape Builder Studio
  isBuildShapeModalOpen: boolean;
  setIsBuildShapeModalOpen: (open: boolean) => void;
  addCustomShapeLayer: (shape: {
    name: string;
    pathData: string;
    width: number;
    height: number;
    fill: string;
    stroke: string;
    borderWidth?: number;
  }) => void;
  // Export Settings & FPS
  exportFps: number;
  setExportFps: (fps: number) => void;
  exportFormat: ExportFormat;
  setExportFormat: (format: ExportFormat) => void;
  isExportSettingsOpen: boolean;
  setIsExportSettingsOpen: (open: boolean) => void;
  // Export
  startExport: (customFps?: number) => void;
  cancelExport: () => void;
  // File System & Project Serialization
  projectFileName: string;
  setProjectFileName: (name: string) => void;
  isSavingProject: boolean;
  lastSavedTimestamp: number | null;
  fileStatusMessage: { text: string; type: 'success' | 'info' | 'error' } | null;
  saveProject: (saveAs?: boolean) => Promise<boolean>;
  openProject: (file?: File) => Promise<boolean>;
  exportAnimationJSONFile: () => void;
  // 50-step Undo / Redo Mechanism
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  historyStepCount: number;
  recordSnapshot: () => void;
  // Manual trigger for canvas re-render
  requestRender: () => void;
}

const MotionContext = createContext<MotionContextType | null>(null);

interface TimeStore {
  subscribe: (fn: () => void) => () => void;
  get: () => number;
}
const TimeStoreContext = createContext<TimeStore | null>(null);

const MAX_HISTORY_STEPS = 50;

interface HistorySnapshot {
  layers: Layer[];
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  duration?: number;
  canvasBg?: string;
  canvasResolution?: CanvasResolution;
}

const PALETTE = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#f43f5e'];

/**
 * Scales an SVG path string's coordinates by sx and sy.
 */
export function scaleSvgPath(d: string, sx: number, sy: number): string {
  if (!d) return d;
  return d.replace(/([a-df-z])\s*([^a-df-z]*)/gi, (match, cmd, argsStr) => {
    const upperCmd = cmd.toUpperCase();
    if (upperCmd === 'Z') return match;

    const rawNums = argsStr.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi);
    if (!rawNums || rawNums.length === 0) return match;
    const nums = rawNums.map(Number);

    if (upperCmd === 'H') {
      return `${cmd} ${nums.map((x: number) => (x * sx).toFixed(1)).join(' ')} `;
    }
    if (upperCmd === 'V') {
      return `${cmd} ${nums.map((y: number) => (y * sy).toFixed(1)).join(' ')} `;
    }
    if (upperCmd === 'M' || upperCmd === 'L' || upperCmd === 'T') {
      const parts: string[] = [];
      for (let i = 0; i < nums.length; i += 2) {
        if (i + 1 < nums.length) {
          parts.push(`${(nums[i] * sx).toFixed(1)} ${(nums[i + 1] * sy).toFixed(1)}`);
        }
      }
      return `${cmd} ${parts.join(' ')} `;
    }
    if (upperCmd === 'C') {
      const parts: string[] = [];
      for (let i = 0; i < nums.length; i += 6) {
        if (i + 5 < nums.length) {
          const cp1x = (nums[i] * sx).toFixed(1);
          const cp1y = (nums[i + 1] * sy).toFixed(1);
          const cp2x = (nums[i + 2] * sx).toFixed(1);
          const cp2y = (nums[i + 3] * sy).toFixed(1);
          const x = (nums[i + 4] * sx).toFixed(1);
          const y = (nums[i + 5] * sy).toFixed(1);
          parts.push(`${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${x} ${y}`);
        }
      }
      return `${cmd} ${parts.join(' ')} `;
    }
    if (upperCmd === 'S' || upperCmd === 'Q') {
      const parts: string[] = [];
      for (let i = 0; i < nums.length; i += 4) {
        if (i + 3 < nums.length) {
          parts.push(
            `${(nums[i] * sx).toFixed(1)} ${(nums[i + 1] * sy).toFixed(1)}, ${(nums[i + 2] * sx).toFixed(1)} ${(nums[i + 3] * sy).toFixed(1)}`
          );
        }
      }
      return `${cmd} ${parts.join(' ')} `;
    }
    if (upperCmd === 'A') {
      const parts: string[] = [];
      for (let i = 0; i < nums.length; i += 7) {
        if (i + 6 < nums.length) {
          const rx = (nums[i] * sx).toFixed(1);
          const ry = (nums[i + 1] * sy).toFixed(1);
          const xRot = nums[i + 2];
          const largeArc = nums[i + 3];
          const sweep = nums[i + 4];
          const x = (nums[i + 5] * sx).toFixed(1);
          const y = (nums[i + 6] * sy).toFixed(1);
          parts.push(`${rx} ${ry} ${xRot} ${largeArc} ${sweep} ${x} ${y}`);
        }
      }
      return `${cmd} ${parts.join(' ')} `;
    }
    return match;
  });
}

/**
 * Scales a layer by one uniform factor so the scene keeps its exact look at a new size: dimensions,
 * positions, keyframes, strokes, radii, text and every other pixel-based metric.
 *
 * The factor is the "contain" fit, min(scaleX, scaleY): the old frame always fits inside the new one,
 * so changing the aspect ratio never crops the scene (it is centred with empty space on the long side).
 * Values are rounded to 0.01 px rather than whole pixels, so scaling down and back up returns the
 * original values instead of drifting (a 1 px border must not come back as 2 px).
 */
export function scaleLayerToResolution(
  layer: Layer,
  scaleX: number,
  scaleY: number,
  oldRes?: CanvasResolution,
  newRes?: CanvasResolution
): Layer {
  const uniformScale = Math.max(0.0001, Math.min(scaleX, scaleY));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  /** scales a pixel metric (never below `min`) */
  const px = (v: number, min = 0) => Math.max(min, r2(v * uniformScale));

  const hasRes = !!(oldRes && newRes && oldRes.width > 0 && oldRes.height > 0);
  const oldMidX = hasRes ? oldRes.width / 2 : 0;
  const newMidX = hasRes ? newRes.width / 2 : 0;
  const oldMidY = hasRes ? oldRes.height / 2 : 0;
  const newMidY = hasRes ? newRes.height / 2 : 0;
  // Parented layers use local offsets, so they only scale (no re-centering)
  const isChild = Boolean(layer.parentId);
  const mapX = (v: number) => r2(hasRes && !isChild ? newMidX + (v - oldMidX) * uniformScale : v * uniformScale);
  const mapY = (v: number) => r2(hasRes && !isChild ? newMidY + (v - oldMidY) * uniformScale : v * uniformScale);

  const newKeyframes = { ...layer.keyframes };
  if (newKeyframes.x) newKeyframes.x = newKeyframes.x.map((kf) => ({ ...kf, value: mapX(kf.value) }));
  if (newKeyframes.y) newKeyframes.y = newKeyframes.y.map((kf) => ({ ...kf, value: mapY(kf.value) }));

  const newW = px(layer.width, 0.01);
  const newH = layer.width === layer.height ? newW : px(layer.height, 0.01);

  const updated: Layer = {
    ...layer,
    width: newW,
    height: newH,
    keyframes: newKeyframes,
  };

  // Renderers' built-in pixel sizes follow the layer (4 decimals: a round trip comes back to exactly 1)
  updated.unitScale = Math.round((layer.unitScale ?? 1) * uniformScale * 10000) / 10000;

  // Static (un-keyframed) positions must move too, or layers drift off-centre on resolution change
  if (typeof layer.x === 'number') updated.x = mapX(layer.x);
  if (typeof layer.y === 'number') updated.y = mapY(layer.y);

  // Plain pixel metrics: scaled when set
  const metrics = [
    'borderWidth',
    'borderRadius',
    'fontSize',
    'letterSpacing',
    'textShadowBlur',
    'textShadowOffsetX',
    'textShadowOffsetY',
    'pathTrackWidth',
    'followerSize',
    'branchLength',
    'branchTrunkLength',
    'branchSpread',
    'branchEndSize',
    'barFontSize',
    'barThickness',
    'arrayItemSize',
    'arrayGap',
    'arrayItemBorderWidth',
    'cardBorderRadius',
    'cardBorderWidth',
    'cardSpread',
    'cardSideBlur',
    'pathDrawStrokeWidth',
    'pathDrawTextFontSize',
    'pathDrawTextOffset',
    'btnFontSize',
    'btnSubtextSize',
    'btnBorderRadius',
    'btnBorderWidth',
    'particleSize',
    'cursorSize',
    'timerFontSize',
    'timerRingThickness',
  ] as const satisfies readonly (keyof Layer)[];
  for (const key of metrics) {
    const v = layer[key];
    if (typeof v === 'number') (updated as unknown as Record<string, number>)[key] = r2(v * uniformScale);
  }

  // Pixel metrics the renderers default when unset: write the scaled default so they scale too
  const withDefaults: [keyof Layer, number][] = [
    ['wiggleAmount', 12],
    ['slideDistance', 120],
    ['cardScrollGap', 24],
    ['filterBlurRadius', 20],
    ['filterGlowRadius', 24],
    ['filterWaveAmplitude', 16],
    ['filterGlitchAmount', 18],
    ['filterWobbleAmount', 12],
    ['filterShatterSpread', 60],
  ];
  const record = updated as unknown as Record<string, unknown>;
  for (const [key, def] of withDefaults) {
    const v = layer[key];
    // only materialize a default where it is in use, to keep untouched layers clean
    const inUse =
      typeof v === 'number' ||
      (key === 'wiggleAmount' && layer.wiggleEnabled) ||
      (key === 'slideDistance' && layer.slideInOut) ||
      (key === 'cardScrollGap' && Boolean(layer.cardItems?.length || layer.cardCount)) ||
      (key.startsWith('filter') && Boolean(layer.filterType && layer.filterType !== 'none'));
    if (inUse) record[key] = r2((typeof v === 'number' ? v : def) * uniformScale);
  }
  if (layer.shapeType === 'graph') {
    updated.graphDotSize = px(layer.graphDotSize ?? 4.5);
    updated.graphLineWidth = px(layer.graphLineWidth ?? 3);
    updated.graphBarRadius = px(layer.graphBarRadius ?? 6);
    updated.graphBarSpacing = px(layer.graphBarSpacing ?? 10);
  } else {
    if (typeof layer.graphDotSize === 'number') updated.graphDotSize = px(layer.graphDotSize);
    if (typeof layer.graphLineWidth === 'number') updated.graphLineWidth = px(layer.graphLineWidth);
    if (typeof layer.graphBarRadius === 'number') updated.graphBarRadius = px(layer.graphBarRadius);
    if (typeof layer.graphBarSpacing === 'number') updated.graphBarSpacing = px(layer.graphBarSpacing);
  }

  // FX stack: pixel parameters per filter (renderer defaults match the legacy single-filter ones)
  if (layer.filters && layer.filters.length > 0) {
    updated.filters = layer.filters.map((f) => ({
      ...f,
      blurRadius: px(f.blurRadius ?? layer.filterBlurRadius ?? 20),
      glowRadius: px(f.glowRadius ?? layer.filterGlowRadius ?? 24),
      waveAmplitude: px(f.waveAmplitude ?? layer.filterWaveAmplitude ?? 16),
      glitchAmount: px(f.glitchAmount ?? layer.filterGlitchAmount ?? 18),
      wobbleAmount: px(f.wobbleAmount ?? layer.filterWobbleAmount ?? 12),
      shatterSpread: px(f.shatterSpread ?? layer.filterShatterSpread ?? 60),
    }));
  }

  // Vector path coordinates
  if (layer.pathData) {
    updated.pathData = scaleSvgPath(layer.pathData, uniformScale, uniformScale);
  }
  if (layer.pathPoints && layer.pathPoints.length > 0) {
    const opt = (v?: number) => (v !== undefined ? r2(v * uniformScale) : undefined);
    updated.pathPoints = layer.pathPoints.map((p) => ({
      ...p,
      x: r2(p.x * uniformScale),
      y: r2(p.y * uniformScale),
      cp1x: opt(p.cp1x),
      cp1y: opt(p.cp1y),
      cp2x: opt(p.cp2x),
      cp2y: opt(p.cp2y),
    }));
  }
  if (layer.branchEndpoints && layer.branchEndpoints.length > 0) {
    updated.branchEndpoints = layer.branchEndpoints.map((p) => ({
      x: r2(p.x * uniformScale),
      y: r2(p.y * uniformScale),
    }));
  }

  // Per-item metrics
  if (layer.cardItems && layer.cardItems.length > 0) {
    updated.cardItems = layer.cardItems.map((item) => ({
      ...item,
      borderWidth: typeof item.borderWidth === 'number' ? px(item.borderWidth) : item.borderWidth,
      borderRadius: typeof item.borderRadius === 'number' ? px(item.borderRadius) : item.borderRadius,
    }));
  }
  if (layer.arrayElements && layer.arrayElements.length > 0) {
    updated.arrayElements = layer.arrayElements.map((el) => ({
      ...el,
      borderWidth: typeof el.borderWidth === 'number' ? px(el.borderWidth) : el.borderWidth,
      fontSize: typeof el.fontSize === 'number' ? px(el.fontSize) : el.fontSize,
    }));
  }

  return updated;
}

/**
 * Re-parents each child (in order) to `parentId`, or unparents with null. Children keep their
 * on-screen position and their animation: transform keyframes are re-expressed in the new
 * parent's space. Layers that would create a cycle are skipped. Returns how many changed.
 */
function reparentLayers(
  prev: Layer[],
  childIds: string[],
  parentId: string | null,
  t: number
): { next: Layer[]; changed: number } {
  let next = prev;
  let changed = 0;
  for (const childId of childIds) {
    const child = next.find((l) => l.id === childId);
    if (!child || (child.parentId ?? null) === parentId) continue;
    if (parentId && (parentId === childId || isDescendantOf(parentId, childId, next))) continue;
    const oldParent = child.parentId ? next.find((l) => l.id === child.parentId) : undefined;
    const newParent = parentId ? next.find((l) => l.id === parentId) : undefined;
    if (parentId && !newParent) continue;
    const rebased = rebaseLayerTransform(
      child,
      oldParent ? getLayerWorldTransformAtTime(oldParent, next, t) : null,
      newParent ? getLayerWorldTransformAtTime(newParent, next, t) : null
    );
    next = next.map((l) => (l.id === childId ? { ...l, ...rebased, parentId } : l));
    changed++;
  }
  return { next, changed };
}

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [editingTextLayerId, setEditingTextLayerId] = useState<string | null>(null);
  const [selectedLayerIds, setSelectedLayerIdsState] = useState<string[]>([]);
  const [selectedKeyframe, setSelectedKeyframe] = useState<SelectedKeyframeRef | null>(null);
  const [selectedKeyframes, setSelectedKeyframes] = useState<SelectedKeyframeRef[]>([]);
  const [isAutoKeyframe, setIsAutoKeyframeState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('motionfx_auto_keyframe') === 'true';
      } catch {
        return false;
      }
    }
    return false;
  });

  const toggleAutoKeyframe = useCallback(() => {
    setIsAutoKeyframeState((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('motionfx_auto_keyframe', String(next));
        } catch { }
      }
      return next;
    });
  }, []);

  const setIsAutoKeyframe = useCallback((val: boolean) => {
    setIsAutoKeyframeState(val);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('motionfx_auto_keyframe', String(val));
      } catch { }
    }
  }, []);
  const [isSnappingEnabled, setIsSnappingEnabledState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('motionfx_snapping_enabled');
        return saved !== null ? saved === 'true' : true;
      } catch {
        return true;
      }
    }
    return true;
  });

  const toggleSnapping = useCallback(() => {
    setIsSnappingEnabledState((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('motionfx_snapping_enabled', String(next));
        } catch { }
      }
      return next;
    });
  }, []);

  const setIsSnappingEnabled = useCallback((val: boolean) => {
    setIsSnappingEnabledState(val);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('motionfx_snapping_enabled', String(val));
      } catch { }
    }
  }, []);

  const [currentTime, setCurrentTimeState] = useState<number>(0);
  const [duration, setDurationState] = useState<number>(5.0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(true);
  const [canvasBg, setCanvasBg] = useState<string>('#090b10');
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [canvasResolution, setCanvasResolutionState] = useState<CanvasResolution>({
    width: 800,
    height: 450,
  });
  const [isResolutionModalOpen, setIsResolutionModalOpen] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress>({
    isExporting: false,
    progress: 0,
    currentSec: 0,
    totalSec: 0,
    fps: 60,
  });

  // Compositions State
  const [compositions, setCompositions] = useState<Composition[]>([
    {
      id: 'comp_default',
      name: 'Blank Composition',
      layers: [],
      duration: 5.0,
      canvasBg: '#090b10',
      resolution: { width: 800, height: 450 },
      createdAt: Date.now(),
    },
  ]);
  const [activeCompId, setActiveCompId] = useState<string>('comp_default');
  const compositionsRef = useRef<Composition[]>(compositions);
  const activeCompIdRef = useRef<string>(activeCompId);
  compositionsRef.current = compositions;
  activeCompIdRef.current = activeCompId;

  const activeCompositionName = useMemo(() => {
    const active = compositions.find((c) => c.id === activeCompId);
    return active ? active.name : 'Blank Composition';
  }, [compositions, activeCompId]);

  const persistCompositions = useCallback((comps: Composition[], currentActiveId: string) => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('motionfx_compositions', JSON.stringify(comps));
        localStorage.setItem('motionfx_active_comp_id', currentActiveId);
      } catch (e) {
        console.warn('Failed to persist compositions:', e);
      }
    }
  }, []);

  const [exportFps, setExportFpsState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('motionfx_export_fps');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (parsed === 60 || parsed === 120 || parsed === 30) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return 60;
  });

  const exportFpsRef = useRef<number>(30);
  exportFpsRef.current = exportFps;

  const setExportFps = useCallback((fps: number) => {
    setExportFpsState(fps);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('motionfx_export_fps', String(fps));
      } catch {
        // ignore
      }
    }
  }, []);

  const [exportFormat, setExportFormatState] = useState<ExportFormat>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('motionfx_export_format');
        if (saved === 'mp4' || saved === 'webm') return saved;
      } catch {
        // ignore
      }
    }
    return 'mp4';
  });

  const setExportFormat = useCallback((format: ExportFormat) => {
    setExportFormatState(format);
    try {
      localStorage.setItem('motionfx_export_format', format);
    } catch {
      // ignore
    }
  }, []);

  const [isExportSettingsOpen, setIsExportSettingsOpen] = useState<boolean>(false);
  const [isBuildShapeModalOpen, setIsBuildShapeModalOpen] = useState<boolean>(false);

  // 50-step Undo / Redo History Stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Refs for tracking synchronous state without stale closures
  const layersRef = useRef<Layer[]>(layers);
  layersRef.current = layers;
  const selectedLayerIdRef = useRef<string | null>(selectedLayerId);
  selectedLayerIdRef.current = selectedLayerId;
  const selectedLayerIdsRef = useRef<string[]>(selectedLayerIds);
  selectedLayerIdsRef.current = selectedLayerIds;
  const durationRef = useRef<number>(duration);
  durationRef.current = duration;
  const canvasBgRef = useRef<string>(canvasBg);
  canvasBgRef.current = canvasBg;
  const canvasResolutionRef = useRef<CanvasResolution>(canvasResolution);
  canvasResolutionRef.current = canvasResolution;
  const lastSnapshotTimeRef = useRef<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const exporterRef = useRef<VideoExporter | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  // Live playhead time. Updated every frame without re-rendering React; the
  // `currentTime` state above is a UI copy that is throttled (and frozen while playing).
  const currentTimeRef = useRef<number>(0);
  const timeListenersRef = useRef<Set<() => void>>(new Set());
  const drawFrameRef = useRef<((t: number) => void) | null>(null);
  const uiTimeTimerRef = useRef<number | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;
  const publishTime = useCallback((t: number, immediateUi = false) => {
    currentTimeRef.current = t;
    timeListenersRef.current.forEach((fn) => fn());
    drawFrameRef.current?.(t);
    if (immediateUi) {
      if (uiTimeTimerRef.current !== null) {
        window.clearTimeout(uiTimeTimerRef.current);
        uiTimeTimerRef.current = null;
      }
      setCurrentTimeState(t);
      return;
    }
    if (isPlayingRef.current) return; // the UI catches up when playback pauses
    if (uiTimeTimerRef.current === null) {
      uiTimeTimerRef.current = window.setTimeout(() => {
        uiTimeTimerRef.current = null;
        setCurrentTimeState(currentTimeRef.current);
      }, 90);
    }
  }, []);
  const timeStore = useMemo(
    () => ({
      subscribe: (fn: () => void) => {
        timeListenersRef.current.add(fn);
        return () => {
          timeListenersRef.current.delete(fn);
        };
      },
      get: () => currentTimeRef.current,
    }),
    []
  );
  const triggeredAudioLayersRef = useRef<Set<string>>(new Set());
  const activeAudioHandlesRef = useRef<Array<{ stop: () => void }>>([]);
  const stopAllActiveAudio = useCallback(() => {
    activeAudioHandlesRef.current.forEach((h) => {
      try { h.stop(); } catch { }
    });
    activeAudioHandlesRef.current = [];
  }, []);

  // Push snapshot to undo stack
  const pushUndo = useCallback((force: boolean = true) => {
    const now = Date.now();
    if (!force && now - lastSnapshotTimeRef.current < 400) {
      return;
    }
    lastSnapshotTimeRef.current = now;

    const snapshot: HistorySnapshot = {
      layers: JSON.parse(JSON.stringify(layersRef.current)),
      selectedLayerId: selectedLayerIdRef.current,
      selectedLayerIds: [...selectedLayerIdsRef.current],
      duration: durationRef.current,
      canvasBg: canvasBgRef.current,
      canvasResolution: { ...canvasResolutionRef.current },
    };

    setUndoStack((prev) => {
      const next = [...prev, snapshot];
      if (next.length > MAX_HISTORY_STEPS) {
        return next.slice(next.length - MAX_HISTORY_STEPS);
      }
      return next;
    });
    setRedoStack([]);
  }, []);

  const recordSnapshot = useCallback(() => {
    pushUndo(true);
  }, [pushUndo]);

  const undoStackRef = useRef<HistorySnapshot[]>([]);
  undoStackRef.current = undoStack;
  const redoStackRef = useRef<HistorySnapshot[]>([]);
  redoStackRef.current = redoStack;

  const captureSnapshot = useCallback((): HistorySnapshot => ({
    layers: JSON.parse(JSON.stringify(layersRef.current)),
    selectedLayerId: selectedLayerIdRef.current,
    selectedLayerIds: [...selectedLayerIdsRef.current],
    duration: durationRef.current,
    canvasBg: canvasBgRef.current,
    canvasResolution: { ...canvasResolutionRef.current },
  }), []);

  const restoreSnapshot = useCallback((target: HistorySnapshot) => {
    setLayers(target.layers);
    setSelectedLayerId(target.selectedLayerId);
    setSelectedLayerIdsState(
      target.selectedLayerIds ?? (target.selectedLayerId ? [target.selectedLayerId] : [])
    );
    if (target.duration !== undefined) setDurationState(target.duration);
    if (target.canvasBg !== undefined) setCanvasBg(target.canvasBg);
    if (target.canvasResolution) {
      setCanvasResolutionState(target.canvasResolution);
      try {
        localStorage.setItem('motionfx_canvas_resolution', JSON.stringify(target.canvasResolution));
      } catch { }
    }
    setSelectedKeyframe(null);
    setSelectedKeyframes([]);
  }, []);

  // NOTE: side effects are kept out of state updater functions so React StrictMode
  // (which double-invokes updaters) never pushes duplicate history entries.
  const undo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const target = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    const nextRedo = [...redoStackRef.current, captureSnapshot()].slice(-MAX_HISTORY_STEPS);
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    restoreSnapshot(target);
  }, [captureSnapshot, restoreSnapshot]);

  const redo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const target = stack[stack.length - 1];
    const nextRedo = stack.slice(0, -1);
    const nextUndo = [...undoStackRef.current, captureSnapshot()].slice(-MAX_HISTORY_STEPS);
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    restoreSnapshot(target);
  }, [captureSnapshot, restoreSnapshot]);


  // Change canvas resolution with proportional layer & border scaling
  const setCanvasResolution = useCallback(
    (newRes: CanvasResolution, scaleLayers: boolean = true) => {
      const validWidth = Math.max(100, Math.min(7680, Math.round(newRes.width) || 800));
      const validHeight = Math.max(100, Math.min(4320, Math.round(newRes.height) || 450));
      const finalized: CanvasResolution = { width: validWidth, height: validHeight };

      pushUndo(true);

      const oldRes = canvasResolutionRef.current;
      if (scaleLayers && oldRes.width > 0 && oldRes.height > 0) {
        // Fit the scene's frame (the whole old canvas, or the area kept from an earlier aspect change) inside
        // the new canvas with one uniform factor, centred: nothing gets cropped or stretched, and changing back
        // to the original aspect ratio fills the canvas at the original size again.
        const frame =
          oldRes.sceneFrame && oldRes.sceneFrame.width > 0 && oldRes.sceneFrame.height > 0
            ? oldRes.sceneFrame
            : { width: oldRes.width, height: oldRes.height };
        const scale = Math.min(validWidth / frame.width, validHeight / frame.height);
        const newFrame = { width: frame.width * scale, height: frame.height * scale };
        const fillsCanvas =
          Math.abs(newFrame.width - validWidth) < 0.5 && Math.abs(newFrame.height - validHeight) < 0.5;
        if (!fillsCanvas) finalized.sceneFrame = newFrame;

        setLayers((prevLayers) =>
          prevLayers.map((layer) => scaleLayerToResolution(layer, scale, scale, oldRes, finalized))
        );
      }

      setCanvasResolutionState(finalized);
      try {
        localStorage.setItem('motionfx_canvas_resolution', JSON.stringify(finalized));
      } catch (err) {
        console.warn('Failed to save resolution to localStorage:', err);
      }
    },
    [pushUndo]
  );

  // Selected layer derived
  const selectedLayer = useMemo(() => {
    return layers.find((l) => l.id === selectedLayerId) || null;
  }, [layers, selectedLayerId]);

  // Canvas Redraw Routine
  const drawCurrentFrame = useCallback(
    (timeToRender: number) => {
      // While exporting, the exporter owns the video elements (and, in the real-time fallback, this canvas):
      // a redraw here would paint the playhead frame into the recording
      if (exportProgress.isExporting) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Video elements follow the playhead
      syncVideoLayers(layers, timeToRender, isPlayingRef.current);

      renderSceneAtTime(ctx, canvas.width, canvas.height, layers, timeToRender, duration, {
        canvasBg,
        showGuides,
        selectedLayerId,
        hideSelectionGizmo: exportProgress.isExporting,
        editingTextLayerId,
      });
    },
    [layers, duration, canvasBg, showGuides, selectedLayerId, exportProgress.isExporting, editingTextLayerId]
  );

  drawFrameRef.current = drawCurrentFrame;

  const requestRender = useCallback(() => {
    drawCurrentFrame(currentTimeRef.current);
  }, [drawCurrentFrame]);

  useEffect(() => {
    drawCurrentFrame(currentTimeRef.current);
  }, [drawCurrentFrame, currentTime]);

  // When playback stops, sync the UI time copy with the live playhead
  useEffect(() => {
    if (!isPlaying) setCurrentTimeState(currentTimeRef.current);
  }, [isPlaying]);

  // Re-render whenever an asynchronous Google Font finishes loading (debounced per frame)
  useEffect(() => {
    preloadPopularFonts();
    let rafId: number | null = null;
    const handleFontLoaded = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        drawCurrentFrame(currentTimeRef.current);
        rafId = null;
      });
    };
    window.addEventListener('motionfx-font-loaded', handleFontLoaded);
    // Video frames arrive asynchronously (load / seek): redraw when one is ready
    window.addEventListener('motionfx-media-frame', handleFontLoaded);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('motionfx-font-loaded', handleFontLoaded);
      window.removeEventListener('motionfx-media-frame', handleFontLoaded);
    };
  }, [drawCurrentFrame]);

  // Pausing must also pause video clips at the playhead
  useEffect(() => {
    if (!isPlaying) syncVideoLayers(layersRef.current, currentTimeRef.current, false);
  }, [isPlaying]);
  useEffect(() => () => pauseAllVideos(), []);

  // Set Current Time with Clamp
  const setCurrentTime = useCallback(
    (t: number) => {
      triggeredAudioLayersRef.current.clear();
      const clamped = Math.max(0, Math.min(duration, t));
      publishTime(clamped);
    },
    [duration]
  );

  const setDuration = useCallback(
    (d: number) => {
      const valid = Math.max(0.5, Math.min(300, Math.round(d * 100) / 100 || 5.0));
      pushUndo(true);
      setDurationState(valid);
      if (currentTimeRef.current > valid) publishTime(valid, true);
      try {
        localStorage.setItem('motionfx_duration', valid.toString());
      } catch { }
    },
    [publishTime, pushUndo]
  );

  // Animation Loop for Smooth Playback
  useEffect(() => {
    if (!isPlaying) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      return;
    }

    lastTimeRef.current = performance.now();
    let isFirstFrame = true;

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      let prevTime = currentTimeRef.current;
      let nextTime = prevTime + dt;
      let shouldStop = false;

      if (nextTime >= duration) {
        if (isLooping) {
          nextTime = 0;
          // Treat the wrap as coming from just before 0 so layers starting at 0s re-trigger
          prevTime = -0.0001;
          triggeredAudioLayersRef.current.clear();
          stopAllActiveAudio();
        } else {
          nextTime = duration;
          shouldStop = true;
        }
      }

      // Resume custom music that should already be playing when playback starts mid-clip
      if (isFirstFrame) {
        isFirstFrame = false;
        layersRef.current.forEach((l) => {
          if (l.type !== 'audio' || !l.visible || l.audioMuted) return;
          const isCustom = l.audioType === 'custom' && Boolean(l.audioCustomUrl);
          const isBed = !isCustom && l.soundEffect === 'ambientBed';
          if (!isCustom && !isBed) return;
          const st = l.startTime ?? 0;
          const en = l.endTime ?? duration;
          if (prevTime > st + 0.02 && prevTime < en - 0.5 && !triggeredAudioLayersRef.current.has(l.id)) {
            triggeredAudioLayersRef.current.add(l.id);
            const vol = typeof l.audioVolume === 'number' ? l.audioVolume : 80;
            const pitch = typeof l.audioPitch === 'number' ? l.audioPitch : 1.0;
            if (isCustom) {
              playCustomAudio(l.audioCustomUrl!, vol, pitch, prevTime - st, Boolean(l.audioLoop)).then((h) =>
                activeAudioHandlesRef.current.push(h)
              );
            } else {
              // Music bed: play the remaining length so it still ends with the layer
              activeAudioHandlesRef.current.push(playSoundEffect('ambientBed', vol, pitch, undefined, en - prevTime));
            }
          }
        });
      }

      // Check audio playback for active audio layers
      const activeLayers = layersRef.current;
      for (let i = 0; i < activeLayers.length; i++) {
        const l = activeLayers[i];
        if (l.type === 'audio' && l.visible && !l.audioMuted) {
          const st = l.startTime ?? 0;
          if (prevTime <= st && nextTime >= st && !triggeredAudioLayersRef.current.has(l.id)) {
            triggeredAudioLayersRef.current.add(l.id);
            const vol = typeof l.audioVolume === 'number' ? l.audioVolume : 80;
            const pitch = typeof l.audioPitch === 'number' ? l.audioPitch : 1.0;
            if (l.audioType === 'custom' && l.audioCustomUrl) {
              playCustomAudio(l.audioCustomUrl, vol, pitch, 0, Boolean(l.audioLoop)).then((h) =>
                activeAudioHandlesRef.current.push(h)
              );
            } else {
              activeAudioHandlesRef.current.push(
                playSoundEffect(
                  l.soundEffect || 'whoosh',
                  vol,
                  pitch,
                  undefined,
                  Math.max(0.1, (l.endTime ?? duration) - st)
                )
              );
            }
          }
        }
      }

      publishTime(nextTime);

      if (shouldStop) {
        setIsPlaying(false);
      } else {
        animationFrameRef.current = requestAnimationFrame(loop);
      }
    };

    animationFrameRef.current = requestAnimationFrame(loop);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      // Pausing / stopping playback must silence long-running music tracks
      stopAllActiveAudio();
      triggeredAudioLayersRef.current.clear();
    };
  }, [isPlaying, duration, isLooping, stopAllActiveAudio]);

  // Playback Controls
  const togglePlay = useCallback(() => {
    if (!isPlaying && currentTimeRef.current >= duration) {
      publishTime(0, true);
      triggeredAudioLayersRef.current.clear();
    }
    setIsPlaying((prev) => !prev);
  }, [isPlaying, duration]);

  const pausePlay = useCallback(() => setIsPlaying(false), []);

  const stopPlay = useCallback(() => {
    setIsPlaying(false);
    publishTime(0, true);
    triggeredAudioLayersRef.current.clear();
  }, []);

  const seekToStart = useCallback(() => {
    publishTime(0, true);
    triggeredAudioLayersRef.current.clear();
  }, []);

  const toggleLoop = useCallback(() => setIsLooping((v) => !v), []);

  // Layer Creation Functions
  const addShape = useCallback(
    (shapeType: ShapeType) => {
      pushUndo(true);
      const res = canvasResolutionRef.current;
      const sx = res.width / 800;
      const sy = res.height / 450;
      const us = Math.sqrt(sx * sy);
      const centerX = Math.round(res.width / 2);
      const centerY = Math.round(res.height / 2);
      const offset = (layers.length % 5) * Math.round(20 * us);
      const color = PALETTE[layers.length % PALETTE.length];

      const newLayer: Layer = createShapeLayer(shapeType, {
        index: layers.length,
        color,
        x: centerX + offset,
        y: centerY + offset,
      });

      const scaled = us === 1 ? newLayer : { ...scaleLayerToResolution(newLayer, us, us), x: newLayer.x, y: newLayer.y };
      setLayers((prev) => [scaled, ...prev]);
      setSelectedLayerId(scaled.id);
      setSelectedLayerIdsState([scaled.id]);
    },
    [layers.length, pushUndo]
  );

  const addCustomShape = useCallback(
    (
      name: string,
      pathData: string,
      width: number,
      height: number,
      fill: string = '#6366f1',
      stroke: string = '#ffffff'
    ) => {
      pushUndo(true);
      const res = canvasResolutionRef.current;
      const sx = res.width / 800;
      const sy = res.height / 450;
      const us = Math.sqrt(sx * sy);
      const centerX = Math.round(res.width / 2);
      const centerY = Math.round(res.height / 2);
      const offset = (layers.length % 5) * Math.round(20 * us);

      const scaledPath = scaleSvgPath(pathData, us, us);

      const newLayer: Layer = {
        id: uid('custom_shape'),
        name: name || `Custom Shape ${layers.length + 1}`,
        type: 'shape',
        shapeType: 'custom',
        pathData: scaledPath,
        visible: true,
        width: Math.max(40, Math.round(width * us)),
        height: Math.max(40, Math.round(height * us)),
        fill,
        stroke,
        borderWidth: Math.max(1, Math.round(3 * us)),
        borderRadius: 0,
        borderStyle: 'solid',
        animateDash: false,
        easing: 'easeOutCubic',
        x: centerX + offset - Math.round(30 * us),
        y: centerY + offset - Math.round(30 * us),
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
        },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);
    },
    [layers.length, pushUndo]
  );

  const addText = useCallback(
    (textEffect: TextEffect = 'none') => {
      pushUndo(true);
      const res = canvasResolutionRef.current;
      const sx = res.width / 800;
      const sy = res.height / 450;
      const us = Math.sqrt(sx * sy);
      const centerX = Math.round(res.width / 2);
      const centerY = Math.round(res.height / 2);

      const newLayer: Layer = {
        id: uid('text'),
        name: `Text ${layers.length + 1}`,
        type: 'text',
        visible: true,
        text: 'MOTION FLOW',
        morphTarget: 'FUTURE DESIGN',
        fontSize: Math.max(12, Math.round(52 * us)),
        fontFamily: 'Inter',
        fontWeight: 'bold',
        fontStyle: 'normal',
        fill: '#ffffff',
        stroke: '#6366f1',
        borderWidth: 0,
        borderRadius: 0,
        borderStyle: 'none',
        animateDash: false,
        textEffect: textEffect || 'none',
        textProgress: 100,
        textSpeed: 1.0,
        startTime: 0,
        endTime: durationRef.current,
        easing: 'easeOutCubic',
        width: Math.max(80, Math.round(340 * us)),
        height: Math.max(20, Math.round(60 * us)),
        x: centerX,
        y: centerY,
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
          ...(textEffect && textEffect !== 'none'
            ? {
              textProgress: [
                { time: 0, value: 0 },
                { time: 2.0, value: 100 },
              ],
            }
            : {}),
        },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);
    },
    [layers.length, pushUndo]
  );

  const addAudio = useCallback(
    (soundEffect: SoundEffectType = 'whoosh') => {
      pushUndo(true);
      const curTime = currentTimeRef.current;
      const meta = SOUND_EFFECTS_CATALOG.find((s) => s.type === soundEffect);
      const sfxDuration = meta ? meta.duration : 0.5;

      const newLayer: Layer = {
        id: uid('audio'),
        name: `Audio: ${meta?.label || soundEffect}`,
        type: 'audio',
        visible: true,
        soundEffect,
        audioType: 'sfx',
        audioVolume: 80,
        audioPitch: 1.0,
        audioLoop: false,
        audioMuted: false,
        startTime: curTime,
        endTime: Math.min(durationRef.current, curTime + sfxDuration),
        easing: 'linear',
        fill: '#ec4899',
        stroke: '#f472b6',
        borderWidth: 0,
        borderRadius: 0,
        borderStyle: 'none',
        animateDash: false,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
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
        },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);

      try {
        playSoundEffect(soundEffect, 80, 1.0);
      } catch { }
    },
    [pushUndo]
  );

  const addImage = useCallback(
    (src: string, name: string = 'PNG Asset', w = 150, h = 150) => {
      pushUndo(true);
      const res = canvasResolutionRef.current;
      const sx = res.width / 800;
      const sy = res.height / 450;
      const us = Math.sqrt(sx * sy);
      const centerX = Math.round(res.width / 2);
      const centerY = Math.round(res.height / 2);

      const newLayer: Layer = {
        id: uid('img'),
        name,
        type: 'image',
        imageSrc: src,
        visible: true,
        width: Math.max(20, Math.round(w * us)),
        height: Math.max(20, Math.round(h * us)),
        fill: '#ffffff',
        stroke: '#ffffff',
        borderWidth: 0,
        borderRadius: Math.round(14 * us),
        borderStyle: 'none',
        animateDash: false,
        easing: 'easeOutCubic',
        x: centerX,
        y: centerY,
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
        },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);
    },
    [pushUndo]
  );

  const addVideo = useCallback(
    (video: VideoImportInfo) => {
      pushUndo(true);
      const res = canvasResolutionRef.current;
      const us = Math.sqrt((res.width / 800) * (res.height / 450));
      const vw = Math.max(1, video.width);
      const vh = Math.max(1, video.height);
      // Fit inside 60% of the canvas, keeping the clip's aspect ratio
      const fit = Math.min((res.width * 0.6) / vw, (res.height * 0.6) / vh);
      const comp = durationRef.current;
      let start = currentTimeRef.current;
      if (start >= comp - 0.1) start = 0;
      const clipLen = video.duration > 0 ? video.duration : comp;

      const newLayer: Layer = {
        id: uid('video'),
        name: video.name,
        type: 'video',
        visible: true,
        videoAssetId: video.assetId,
        videoName: video.name,
        videoDuration: video.duration,
        videoNaturalWidth: vw,
        videoNaturalHeight: vh,
        videoTrimStart: 0,
        videoSpeed: 1,
        videoLoop: false,
        videoMuted: false,
        videoVolume: 100,
        videoFit: 'cover',
        width: Math.max(40, Math.round(vw * fit)),
        height: Math.max(24, Math.round(vh * fit)),
        fill: '#000000',
        stroke: '#ffffff',
        borderWidth: 0,
        borderRadius: Math.round(12 * us),
        borderStyle: 'none',
        animateDash: false,
        easing: 'easeOutCubic',
        startTime: start,
        endTime: Math.min(comp, start + clipLen),
        x: Math.round(res.width / 2),
        y: Math.round(res.height / 2),
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        opacity: 1,
        keyframes: { x: [], y: [], scaleX: [], scaleY: [], rotation: [], opacity: [] },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);
    },
    [pushUndo]
  );

  const addSticker = useCallback(
    (presetId?: string) => {
      pushUndo(true);
      const res = canvasResolutionRef.current;
      const sx = res.width / 800;
      const sy = res.height / 450;
      const us = Math.sqrt(sx * sy);
      const centerX = Math.round(res.width / 2);
      const centerY = Math.round(res.height / 2);

      const preset = STICKER_PRESETS.find((p) => p.id === presetId) || STICKER_PRESETS[0];

      const newLayer: Layer = {
        id: uid('sticker'),
        name: `${preset.name} Sticker ${layers.length + 1}`,
        type: 'image',
        isSticker: true,
        stickerId: preset.id,
        imageSrc: preset.dataUrl,
        visible: true,
        width: Math.max(30, Math.round(130 * us)),
        height: Math.max(30, Math.round(130 * us)),
        fill: '#ffffff',
        stroke: '#ffffff',
        borderWidth: 0,
        borderRadius: 0,
        borderStyle: 'none',
        animateDash: false,
        easing: 'easeOutCubic',
        x: centerX,
        y: centerY,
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
        },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);
      setSelectedLayerIdsState([newLayer.id]);
    },
    [layers.length, pushUndo]
  );

  // Layer Update & Management
  const selectLayer = useCallback(
    (id: string | null, isMulti?: boolean, isRange?: boolean) => {
      if (!id) {
        setSelectedLayerId(null);
        setSelectedLayerIdsState([]);
        setSelectedKeyframe(null);
        return;
      }

      if (isMulti) {
        setSelectedLayerIdsState((prev) => {
          const exists = prev.includes(id);
          const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
          setSelectedLayerId(next[0] || null);
          return next;
        });
        setSelectedKeyframe(null);
        return;
      }

      if (isRange && selectedLayerIdsRef.current.length > 0) {
        const allLayers = layersRef.current;
        const lastId = selectedLayerIdsRef.current[0];
        const idx1 = allLayers.findIndex((l) => l.id === lastId);
        const idx2 = allLayers.findIndex((l) => l.id === id);

        if (idx1 !== -1 && idx2 !== -1) {
          const start = Math.min(idx1, idx2);
          const end = Math.max(idx1, idx2);
          const rangeIds = allLayers.slice(start, end + 1).map((l) => l.id);
          setSelectedLayerIdsState(rangeIds);
          setSelectedLayerId(id);
          setSelectedKeyframe(null);
          return;
        }
      }

      setSelectedLayerId(id);
      setSelectedLayerIdsState([id]);
      setSelectedKeyframe(null);
    },
    []
  );

  const selectMultipleLayers = useCallback((ids: string[]) => {
    setSelectedLayerIdsState(ids);
    setSelectedLayerId(ids[0] || null);
    setSelectedKeyframe(null);
  }, []);

  const selectAllLayers = useCallback(() => {
    const allIds = layersRef.current.map((l) => l.id);
    setSelectedLayerIdsState(allIds);
    setSelectedLayerId(allIds[0] || null);
    setSelectedKeyframe(null);
  }, []);

  const clearSelectedLayers = useCallback(() => {
    setSelectedLayerIdsState([]);
    setSelectedLayerId(null);
    setSelectedKeyframe(null);
  }, []);

  const updateLayer = useCallback(
    (id: string, updates: Partial<Layer>, skipSnapshot: boolean = false) => {
      if (!skipSnapshot) {
        pushUndo(false);
      }
      setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...updates } : l)));
    },
    [pushUndo]
  );

  const deleteLayer = useCallback(
    (id: string) => {
      pushUndo(true);
      setLayers((prev) => {
        const next = prev.filter((l) => l.id !== id);
        if (selectedLayerIdRef.current === id) {
          const newId = next[0]?.id || null;
          setSelectedLayerId(newId);
          setSelectedLayerIdsState(newId ? [newId] : []);
          setSelectedKeyframe(null);
        } else {
          setSelectedLayerIdsState((prevIds) => prevIds.filter((x) => x !== id));
        }
        return next;
      });
    },
    [pushUndo]
  );

  const deleteLayersBatch = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      pushUndo(true);
      setLayers((prev) => {
        const next = prev.filter((l) => !ids.includes(l.id));
        const remaining = selectedLayerIdsRef.current.filter((x) => !ids.includes(x));
        const newId = remaining[0] || next[0]?.id || null;
        setSelectedLayerId(newId);
        setSelectedLayerIdsState(newId ? [newId] : []);
        setSelectedKeyframe(null);
        return next;
      });
    },
    [pushUndo]
  );

  const duplicateLayer = useCallback(
    (id: string) => {
      pushUndo(true);
      setLayers((prev) => {
        const target = prev.find((l) => l.id === id);
        if (!target) return prev;
        const clone: Layer = JSON.parse(JSON.stringify(target));
        clone.id = uid(target.type);
        clone.name = `${target.name} Copy`;
        if (clone.type !== 'audio') {
          if (clone.x !== undefined) clone.x += 20;
          if (clone.y !== undefined) clone.y += 20;
          clone.keyframes.x?.forEach((k) => (k.value += 20));
          clone.keyframes.y?.forEach((k) => (k.value += 20));
        }
        return [clone, ...prev];
      });
    },
    [pushUndo]
  );

  // ---- One-click motion presets (writes editable keyframes) ----
  const applyMotionPreset = useCallback(
    (
      layerIds: string[],
      presetId: string,
      opts: { duration?: number; placement?: 'auto' | 'playhead'; stagger?: number } = {}
    ) => {
      const preset = MOTION_PRESETS.find((p) => p.id === presetId);
      if (!preset || layerIds.length === 0) return;
      pushUndo(true);
      const dur = opts.duration ?? preset.defaultDuration;
      const placement = opts.placement ?? 'auto';
      const stagger = opts.stagger ?? 0;
      const compDur = durationRef.current;
      const t = currentTimeRef.current;
      // Preserve stack order for staggering (top of stack animates first)
      const ordered = layersRef.current.filter((l) => layerIds.includes(l.id) && l.type !== 'audio');
      const orderMap = new Map(ordered.map((l, i) => [l.id, i]));
      setLayers((prev) =>
        prev.map((l) => {
          const idx = orderMap.get(l.id);
          if (idx === undefined) return l;
          let start = t;
          if (placement === 'auto') {
            if (preset.category === 'in') start = l.startTime ?? 0;
            else if (preset.category === 'out') start = (l.endTime ?? compDur) - dur;
          }
          start += preset.category === 'out' ? -stagger * (ordered.length - 1 - idx) : stagger * idx;
          return applyPresetToLayer(l, preset, { start, duration: dur, compDuration: compDur });
        })
      );
    },
    [pushUndo]
  );

  const setKeyframeEasing = useCallback(
    (layerId: string, prop: AnimatableProp, index: number, easing: EasingType | undefined) => {
      pushUndo(true);
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== layerId) return l;
          const list = [...(l.keyframes?.[prop] || [])];
          if (!list[index]) return l;
          const next = { ...list[index] };
          if (easing) next.easing = easing;
          else delete next.easing;
          list[index] = next;
          return { ...l, keyframes: { ...l.keyframes, [prop]: list } };
        })
      );
    },
    [pushUndo]
  );

  // ---- Clipboard, multi-duplicate, nudge, lock & frame stepping ----
  const clipboardRef = useRef<Layer[]>([]);
  const [hasClipboard, setHasClipboard] = useState<boolean>(false);

  /** Deep-clones layers with fresh ids, remapping parent/group links inside the cloned set. */
  const cloneLayersWithNewIds = useCallback((source: Layer[], offset: number): Layer[] => {
    const idMap = new Map<string, string>();
    source.forEach((l) => idMap.set(l.id, uid(l.type)));
    return source.map((l) => {
      const clone: Layer = JSON.parse(JSON.stringify(l));
      clone.id = idMap.get(l.id)!;
      if (clone.parentId && idMap.has(clone.parentId)) clone.parentId = idMap.get(clone.parentId)!;
      if (clone.groupId && idMap.has(clone.groupId)) clone.groupId = idMap.get(clone.groupId)!;
      if (clone.cardItems) {
        clone.cardItems = clone.cardItems.map((it) =>
          it.sourceLayerId && idMap.has(it.sourceLayerId) ? { ...it, sourceLayerId: idMap.get(it.sourceLayerId)! } : it
        );
      }
      if (clone.followerLayerIds) {
        clone.followerLayerIds = clone.followerLayerIds.map((id) => idMap.get(id) ?? id);
      }
      if (offset && clone.type !== 'audio' && !(clone.parentId && idMap.has(l.parentId || ''))) {
        clone.x = (clone.x ?? 0) + offset;
        clone.y = (clone.y ?? 0) + offset;
        clone.keyframes?.x?.forEach((k) => (k.value += offset));
        clone.keyframes?.y?.forEach((k) => (k.value += offset));
      }
      return clone;
    });
  }, []);

  const getSelectionInStackOrder = useCallback((): Layer[] => {
    const ids = new Set(selectedLayerIdsRef.current.length > 0
      ? selectedLayerIdsRef.current
      : selectedLayerIdRef.current ? [selectedLayerIdRef.current] : []);
    return layersRef.current.filter((l) => ids.has(l.id));
  }, []);

  const duplicateSelectedLayers = useCallback(() => {
    const sel = getSelectionInStackOrder();
    if (sel.length === 0) return;
    pushUndo(true);
    const clones = cloneLayersWithNewIds(sel, 20).map((c, i) => ({ ...c, name: `${sel[i].name} Copy` }));
    setLayers((prev) => [...clones, ...prev]);
    setSelectedLayerIdsState(clones.map((c) => c.id));
    setSelectedLayerId(clones[0].id);
    setSelectedKeyframe(null);
  }, [cloneLayersWithNewIds, getSelectionInStackOrder, pushUndo]);

  const copySelectedLayers = useCallback((): number => {
    const sel = getSelectionInStackOrder();
    if (sel.length === 0) return 0;
    clipboardRef.current = JSON.parse(JSON.stringify(sel));
    setHasClipboard(true);
    return sel.length;
  }, [getSelectionInStackOrder]);

  const pasteLayers = useCallback((): number => {
    if (clipboardRef.current.length === 0) return 0;
    pushUndo(true);
    const clones = cloneLayersWithNewIds(clipboardRef.current, 24);
    // Keep pasted copies cascading if pasted repeatedly
    clipboardRef.current = JSON.parse(JSON.stringify(clones));
    setLayers((prev) => [...clones, ...prev]);
    setSelectedLayerIdsState(clones.map((c) => c.id));
    setSelectedLayerId(clones[0].id);
    setSelectedKeyframe(null);
    return clones.length;
  }, [cloneLayersWithNewIds, pushUndo]);

  const nudgeSelectedLayers = useCallback((dx: number, dy: number) => {
    const sel = getSelectionInStackOrder().filter((l) => !l.locked && l.type !== 'audio');
    if (sel.length === 0) return;
    pushUndo(false);
    const ids = new Set(sel.map((l) => l.id));
    const t = currentTimeRef.current;
    setLayers((prev) =>
      prev.map((l) => {
        if (!ids.has(l.id)) return l;
        let updated = l;
        (['x', 'y'] as const).forEach((prop) => {
          const delta = prop === 'x' ? dx : dy;
          if (!delta) return;
          const kfs = updated.keyframes?.[prop] || [];
          const value = getInterpolatedValue(updated, prop, t) + delta;
          if (kfs.length > 0 || isAutoKeyframe) {
            updated = setOrUpdateKeyframe(updated, prop, t, value);
          } else {
            updated = { ...updated, [prop]: value };
          }
        });
        return updated;
      })
    );
  }, [getSelectionInStackOrder, isAutoKeyframe, pushUndo]);

  const toggleLayerLock = useCallback((id: string) => {
    pushUndo(true);
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)));
  }, [pushUndo]);

  const stepFrame = useCallback((direction: 1 | -1) => {
    const fps = exportFpsRef.current || 30;
    const next = Math.max(0, Math.min(durationRef.current, currentTimeRef.current + direction / fps));
    setIsPlaying(false);
    triggeredAudioLayersRef.current.clear();
    publishTime(next);
  }, []);

  const reorderLayer = useCallback(
    (id: string, direction: 'up' | 'down') => {
      pushUndo(true);
      setLayers((prev) => {
        const idx = prev.findIndex((l) => l.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;

        const updated = [...prev];
        const item = updated.splice(idx, 1)[0];
        updated.splice(targetIdx, 0, item);
        return updated;
      });
    },
    [pushUndo]
  );

  const toggleLayerVisibility = useCallback(
    (id: string) => {
      pushUndo(true);
      setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
    },
    [pushUndo]
  );

  // Layer timeline trimming, moving & splitting (After Effects style)
  const trimLayer = useCallback(
    (id: string, startTime: number, endTime: number, skipSnapshot: boolean = false) => {
      if (!skipSnapshot) {
        pushUndo(false);
      }
      const dur = durationRef.current;
      const cleanStart = Math.max(0, Math.min(dur - 0.05, Math.round(startTime * 20) / 20));
      const cleanEnd = Math.max(cleanStart + 0.05, Math.min(dur, Math.round(endTime * 20) / 20));

      setLayers((prev) =>
        prev.map((l) => (l.id === id ? { ...l, startTime: cleanStart, endTime: cleanEnd } : l))
      );
    },
    [pushUndo]
  );

  const moveLayerTime = useCallback(
    (id: string, dt: number, skipSnapshot: boolean = false) => {
      if (!skipSnapshot) {
        pushUndo(false);
      }
      const dur = durationRef.current;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          const currentStart = l.startTime ?? 0;
          const currentEnd = l.endTime ?? dur;
          const span = currentEnd - currentStart;

          let targetStart = currentStart + dt;
          let targetEnd = currentEnd + dt;

          if (targetStart < 0) {
            targetStart = 0;
            targetEnd = targetStart + span;
          } else if (targetEnd > dur) {
            targetEnd = dur;
            targetStart = Math.max(0, targetEnd - span);
          }

          const actualDt = targetStart - currentStart;

          // Shift all keyframes on this layer by actualDt
          const newKeyframes: Partial<Record<AnimatableProp, Keyframe[]>> = {};
          (Object.entries(l.keyframes) as [AnimatableProp, Keyframe[]][]).forEach(([prop, kfs]) => {
            if (kfs) {
              newKeyframes[prop] = kfs.map((kf) => ({
                ...kf,
                time: Math.max(0, Math.min(dur, Math.round((kf.time + actualDt) * 20) / 20)),
              }));
            }
          });

          return {
            ...l,
            startTime: Math.round(targetStart * 20) / 20,
            endTime: Math.round(targetEnd * 20) / 20,
            keyframes: newKeyframes,
          };
        })
      );
    },
    [pushUndo]
  );

  const splitLayerAtCurrentTime = useCallback(
    (layerId?: string) => {
      const targetId = layerId || selectedLayerIdRef.current;
      if (!targetId) return;

      const curTime = currentTimeRef.current;
      const dur = durationRef.current;

      setLayers((prev) => {
        const targetIdx = prev.findIndex((l) => l.id === targetId);
        if (targetIdx === -1) return prev;
        const target = prev[targetIdx];

        const start = target.startTime ?? 0;
        const end = target.endTime ?? dur;

        // Ensure current time is strictly within layer duration to allow cut
        if (curTime <= start + 0.05 || curTime >= end - 0.05) {
          return prev;
        }

        pushUndo(true);

        // Part 1: existing layer trimmed to [start, curTime]
        const part1Keyframes: Partial<Record<AnimatableProp, Keyframe[]>> = {};
        (Object.entries(target.keyframes) as [AnimatableProp, Keyframe[]][]).forEach(
          ([prop, kfs]) => {
            if (kfs) {
              part1Keyframes[prop] = kfs.filter((kf) => kf.time <= curTime);
            }
          }
        );

        const part1: Layer = {
          ...target,
          endTime: Math.round(curTime * 20) / 20,
          keyframes: part1Keyframes,
        };

        // Part 2: clone trimmed to [curTime, end]
        const part2Keyframes: Partial<Record<AnimatableProp, Keyframe[]>> = {};
        (Object.entries(target.keyframes) as [AnimatableProp, Keyframe[]][]).forEach(
          ([prop, kfs]) => {
            if (kfs) {
              part2Keyframes[prop] = kfs.filter((kf) => kf.time >= curTime);
            }
          }
        );

        const part2Id = uid(target.type);
        const part2: Layer = {
          ...JSON.parse(JSON.stringify(target)),
          id: part2Id,
          name: `${target.name} (Split)`,
          startTime: Math.round(curTime * 20) / 20,
          endTime: end,
          keyframes: part2Keyframes,
        };

        // Insert Part 2 directly next to Part 1
        const next = [...prev];
        next[targetIdx] = part1;
        next.splice(targetIdx, 0, part2);

        setSelectedLayerId(part2Id);
        setSelectedLayerIdsState([part2Id]);
        return next;
      });
    },
    [pushUndo]
  );

  const trimLayerInToCurrentTime = useCallback(
    (layerId?: string) => {
      const targetId = layerId || selectedLayerIdRef.current;
      if (!targetId) return;

      const curTime = currentTimeRef.current;
      const dur = durationRef.current;

      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== targetId) return l;
          const end = l.endTime ?? dur;
          if (curTime >= end - 0.05) return l;
          pushUndo(true);
          return {
            ...l,
            startTime: Math.round(curTime * 20) / 20,
          };
        })
      );
    },
    [pushUndo]
  );

  const trimLayerOutToCurrentTime = useCallback(
    (layerId?: string) => {
      const targetId = layerId || selectedLayerIdRef.current;
      if (!targetId) return;

      const curTime = currentTimeRef.current;

      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== targetId) return l;
          const start = l.startTime ?? 0;
          if (curTime <= start + 0.05) return l;
          pushUndo(true);
          return {
            ...l,
            endTime: Math.round(curTime * 20) / 20,
          };
        })
      );
    },
    [pushUndo]
  );

  // Top-level Layer Transitions (Fade In/Out & Scale In/Out - does not touch normal keyframes)
  const toggleFadeInOut = useCallback(
    (layerId?: string, durationSec: number = 0.5) => {
      const targetId = layerId || selectedLayerIdRef.current;
      if (!targetId) return;

      pushUndo(true);
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== targetId) return l;
          const nextState = !l.fadeInOut;
          return {
            ...l,
            fadeInOut: nextState,
            fadeDuration: l.fadeDuration || durationSec,
          };
        })
      );
    },
    [pushUndo]
  );

  const toggleScaleInOut = useCallback(
    (layerId?: string, durationSec: number = 0.5) => {
      const targetId = layerId || selectedLayerIdRef.current;
      if (!targetId) return;

      pushUndo(true);
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== targetId) return l;
          const nextState = !l.scaleInOut;
          return {
            ...l,
            scaleInOut: nextState,
            scaleDuration: l.scaleDuration || durationSec,
            scaleStartValue: l.scaleStartValue ?? 0,
          };
        })
      );
    },
    [pushUndo]
  );

  // Parenting & Grouping hierarchy
  const setLayerParent = useCallback(
    (layerId: string, parentId: string | null) => {
      pushUndo(true);
      setLayers((prev) => reparentLayers(prev, [layerId], parentId, currentTimeRef.current).next);
    },
    [pushUndo]
  );

  const parentLayersTo = useCallback(
    (childIds: string[], parentId: string): number => {
      const { next, changed } = reparentLayers(layersRef.current, childIds, parentId, currentTimeRef.current);
      if (changed === 0) return 0;
      pushUndo(true);
      setLayers(next);
      return changed;
    },
    [pushUndo]
  );

  const createGroup = useCallback(
    (name: string = 'Group', layerIds?: string[]): string => {
      pushUndo(true);
      const groupId = uid('grp');
      let cx = 400;
      let cy = 225;

      const ids =
        layerIds && layerIds.length > 0
          ? layerIds
          : selectedLayerIdsRef.current.length > 0
            ? selectedLayerIdsRef.current
            : selectedLayerIdRef.current
              ? [selectedLayerIdRef.current]
              : [];

      if (ids.length > 0) {
        const members = layersRef.current.filter((l) => ids.includes(l.id));
        if (members.length > 0) {
          let sumX = 0;
          let sumY = 0;
          members.forEach((m) => {
            const tr = getLayerWorldTransformAtTime(m, layersRef.current, currentTimeRef.current);
            sumX += tr.x;
            sumY += tr.y;
          });
          cx = Math.round(sumX / members.length);
          cy = Math.round(sumY / members.length);
        }
      }

      const groupLayer: Layer = {
        id: groupId,
        name: name || `Group ${layersRef.current.filter((l) => l.isGroup).length + 1}`,
        type: 'group',
        isGroup: true,
        expanded: true,
        visible: true,
        width: 160,
        height: 120,
        fill: 'transparent',
        stroke: '#6366f1',
        borderWidth: 1,
        borderRadius: 8,
        borderStyle: 'none',
        animateDash: false,
        easing: 'easeOutCubic',
        keyframes: {
          x: [{ time: 0, value: cx }],
          y: [{ time: 0, value: cy }],
          scaleX: [{ time: 0, value: 1 }],
          scaleY: [{ time: 0, value: 1 }],
          rotation: [{ time: 0, value: 0 }],
          opacity: [{ time: 0, value: 1 }],
        },
      };

      setLayers((prev) => {
        const updated = prev.map((l) => {
          if (ids.includes(l.id)) {
            const curWorld = getLayerWorldTransformAtTime(l, prev, currentTimeRef.current);
            return {
              ...l,
              parentId: groupId,
              groupId: groupId,
              keyframes: {
                ...l.keyframes,
                x: [{ time: 0, value: Math.round(curWorld.x - cx) }],
                y: [{ time: 0, value: Math.round(curWorld.y - cy) }],
              },
            };
          }
          return l;
        });
        return [groupLayer, ...updated];
      });

      setSelectedLayerId(groupId);
      setSelectedLayerIdsState([groupId]);
      return groupId;
    },
    [pushUndo]
  );

  const addLayersToGroup = useCallback(
    (groupId: string, layerIds?: string[]) => {
      const ids =
        layerIds && layerIds.length > 0
          ? layerIds
          : selectedLayerIdsRef.current.length > 0
            ? selectedLayerIdsRef.current
            : selectedLayerIdRef.current
              ? [selectedLayerIdRef.current]
              : [];

      if (ids.length === 0) return;

      const group = layersRef.current.find((l) => l.id === groupId && l.type === 'group');
      if (!group) return;

      pushUndo(true);

      setLayers((prev) => {
        const targetGroup = prev.find((l) => l.id === groupId && l.type === 'group');
        if (!targetGroup) return prev;

        const groupWorldTr = getLayerWorldTransformAtTime(targetGroup, prev, currentTimeRef.current);

        const updated = prev.map((l) => {
          // Do not group the group into itself, or if not in ids, or if circular loop
          if (!ids.includes(l.id) || l.id === groupId || isDescendantOf(groupId, l.id, prev)) {
            return l;
          }

          if (l.parentId === groupId) return l;

          const childWorldTr = getLayerWorldTransformAtTime(l, prev, currentTimeRef.current);

          const dx = childWorldTr.x - groupWorldTr.x;
          const dy = childWorldTr.y - groupWorldTr.y;
          const rad = (-groupWorldTr.rotation * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);

          const localX = Math.round((dx * cos - dy * sin) / Math.max(0.001, groupWorldTr.scaleX));
          const localY = Math.round((dx * sin + dy * cos) / Math.max(0.001, groupWorldTr.scaleY));
          const localScaleX =
            Math.round((childWorldTr.scaleX / Math.max(0.001, groupWorldTr.scaleX)) * 100) / 100;
          const localScaleY =
            Math.round((childWorldTr.scaleY / Math.max(0.001, groupWorldTr.scaleY)) * 100) / 100;
          const localRotation = Math.round(childWorldTr.rotation - groupWorldTr.rotation);
          const localOpacity =
            groupWorldTr.opacity > 0
              ? Math.round((childWorldTr.opacity / groupWorldTr.opacity) * 100) / 100
              : 1;

          return {
            ...l,
            parentId: groupId,
            groupId: groupId,
            keyframes: {
              ...l.keyframes,
              x: [{ time: 0, value: localX }],
              y: [{ time: 0, value: localY }],
              scaleX: [{ time: 0, value: localScaleX }],
              scaleY: [{ time: 0, value: localScaleY }],
              rotation: [{ time: 0, value: localRotation }],
              opacity: [{ time: 0, value: localOpacity }],
            },
          };
        });

        // Ensure group is expanded
        return updated.map((l) => (l.id === groupId ? { ...l, expanded: true } : l));
      });

      setSelectedLayerId(groupId);
      setSelectedLayerIdsState([groupId]);
    },
    [pushUndo]
  );

  const removeLayersFromGroup = useCallback(
    (layerIds?: string[]) => {
      const ids =
        layerIds && layerIds.length > 0
          ? layerIds
          : selectedLayerIdsRef.current.length > 0
            ? selectedLayerIdsRef.current
            : selectedLayerIdRef.current
              ? [selectedLayerIdRef.current]
              : [];

      if (ids.length === 0) return;

      pushUndo(true);

      setLayers((prev) => {
        return prev.map((l) => {
          if (!ids.includes(l.id) || !l.parentId) return l;

          const childWorldTr = getLayerWorldTransformAtTime(l, prev, currentTimeRef.current);

          return {
            ...l,
            parentId: null,
            groupId: null,
            keyframes: {
              ...l.keyframes,
              x: [{ time: 0, value: Math.round(childWorldTr.x) }],
              y: [{ time: 0, value: Math.round(childWorldTr.y) }],
              scaleX: [{ time: 0, value: Math.round(childWorldTr.scaleX * 100) / 100 }],
              scaleY: [{ time: 0, value: Math.round(childWorldTr.scaleY * 100) / 100 }],
              rotation: [{ time: 0, value: Math.round(childWorldTr.rotation) }],
              opacity: [{ time: 0, value: Math.round(childWorldTr.opacity * 100) / 100 }],
            },
          };
        });
      });
    },
    [pushUndo]
  );

  const ungroupLayer = useCallback(
    (groupId: string) => {
      pushUndo(true);
      setLayers((prev) => {
        return prev
          .filter((l) => l.id !== groupId)
          .map((l) => {
            if (l.parentId === groupId || l.groupId === groupId) {
              const worldTr = getLayerWorldTransformAtTime(l, prev, currentTimeRef.current);
              return {
                ...l,
                parentId: null,
                groupId: null,
                keyframes: {
                  ...l.keyframes,
                  x: [{ time: 0, value: Math.round(worldTr.x) }],
                  y: [{ time: 0, value: Math.round(worldTr.y) }],
                  scaleX: [{ time: 0, value: Math.round(worldTr.scaleX * 100) / 100 }],
                  scaleY: [{ time: 0, value: Math.round(worldTr.scaleY * 100) / 100 }],
                  rotation: [{ time: 0, value: Math.round(worldTr.rotation) }],
                },
              };
            }
            return l;
          });
      });
      if (selectedLayerIdRef.current === groupId) {
        setSelectedLayerId(null);
      }
    },
    [pushUndo]
  );

  const toggleGroupExpand = useCallback((groupId: string) => {
    setLayers((prev) =>
      prev.map((l) =>
        l.id === groupId ? { ...l, expanded: l.expanded === false ? true : false } : l
      )
    );
  }, []);

  const reorderLayersBatch = useCallback(
    (sourceIndex: number, targetIndex: number) => {
      if (sourceIndex === targetIndex) return;
      pushUndo(true);
      setLayers((prev) => {
        if (
          sourceIndex < 0 ||
          sourceIndex >= prev.length ||
          targetIndex < 0 ||
          targetIndex >= prev.length
        ) {
          return prev;
        }
        const next = [...prev];
        const [moved] = next.splice(sourceIndex, 1);
        next.splice(targetIndex, 0, moved);
        return next;
      });
    },
    [pushUndo]
  );

  const mergeSelectedLayers = useCallback(
    (layerIds?: string[]) => {
      const targetIds =
        layerIds && layerIds.length > 0
          ? layerIds
          : selectedLayerIdsRef.current.length > 0
            ? selectedLayerIdsRef.current
            : selectedLayerIdRef.current
              ? [selectedLayerIdRef.current]
              : [];
      if (targetIds.length < 2) return;

      pushUndo(true);

      const targetLayers = layersRef.current.filter((l) => targetIds.includes(l.id));
      if (targetLayers.length < 2) return;

      // 1. Calculate combined world bounding box at currentTime
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      targetLayers.forEach((layer) => {
        const tr = getLayerWorldTransformAtTime(layer, layersRef.current, currentTimeRef.current);
        const w = Math.max(20, (layer.width || 100) * Math.abs(tr.scaleX));
        const h = Math.max(20, (layer.height || 100) * Math.abs(tr.scaleY));
        const hw = w / 2;
        const hh = h / 2;

        minX = Math.min(minX, tr.x - hw);
        minY = Math.min(minY, tr.y - hh);
        maxX = Math.max(maxX, tr.x + hw);
        maxY = Math.max(maxY, tr.y + hh);
      });

      const pad = 6;
      minX = Math.floor(minX - pad);
      minY = Math.floor(minY - pad);
      maxX = Math.ceil(maxX + pad);
      maxY = Math.ceil(maxY + pad);

      const width = Math.max(40, maxX - minX);
      const height = Math.max(40, maxY - minY);
      const centerX = Math.round((minX + maxX) / 2);
      const centerY = Math.round((minY + maxY) / 2);

      // 2. Render target layers in natural bottom-to-top z-order onto offscreen canvas
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) return;

      offCtx.save();
      // Translate so (minX, minY) maps to (0, 0)
      offCtx.translate(-minX, -minY);

      // Render layers from bottom to top (highest index to lowest index in layers array)
      for (let i = layersRef.current.length - 1; i >= 0; i--) {
        const lyr = layersRef.current[i];
        if (targetIds.includes(lyr.id) && lyr.visible) {
          renderSingleLayerToCanvas(offCtx, lyr, layersRef.current, currentTimeRef.current, duration);
        }
      }

      offCtx.restore();

      const mergedDataUrl = offscreen.toDataURL('image/png');

      const mergedLayer: Layer = {
        id: uid('merged'),
        name: `Merged (${targetLayers.map((l) => l.name).slice(0, 2).join(' + ')}${targetLayers.length > 2 ? '...' : ''})`,
        type: 'image',
        imageSrc: mergedDataUrl,
        x: centerX,
        y: centerY,
        width,
        height,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        keyframes: {},
        easing: 'easeOutCubic',
        borderWidth: 0,
        borderRadius: 0,
        borderStyle: 'none',
        animateDash: false,
        fill: '#ffffff',
        stroke: '#ffffff',
      };

      const firstIndex = layersRef.current.findIndex((l) => targetIds.includes(l.id));
      const newLayers = layersRef.current.filter((l) => !targetIds.includes(l.id));
      const insertAt = firstIndex >= 0 ? Math.min(firstIndex, newLayers.length) : newLayers.length;
      newLayers.splice(insertAt, 0, mergedLayer);

      setLayers(newLayers);
      setSelectedLayerId(mergedLayer.id);
      setSelectedLayerIdsState([mergedLayer.id]);
    },
    [duration, pushUndo]
  );

  const addCustomPenShape = useCallback(() => {
    addShape('custom');
  }, [addShape]);

  // Keyframe Actions
  const setAnimPropValue = useCallback(
    (layerId: string, prop: AnimatableProp, value: number, skipSnapshot: boolean = false) => {
      if (!skipSnapshot) {
        pushUndo(false);
      }
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== layerId) return l;

          if (isAutoKeyframe) {
            return setOrUpdateKeyframe(l, prop, currentTimeRef.current, value);
          }

          // Auto keyframe is OFF:
          // Check if there is an existing keyframe at currentTime (within 0.04s)
          const kfs = l.keyframes?.[prop] || [];
          const existingIdx = kfs.findIndex((k) => Math.abs(k.time - currentTimeRef.current) < 0.04);
          if (existingIdx !== -1) {
            const updatedKfs = [...kfs];
            updatedKfs[existingIdx] = { ...updatedKfs[existingIdx], value };
            return {
              ...l,
              [prop]: value,
              keyframes: {
                ...l.keyframes,
                [prop]: updatedKfs,
              },
            };
          }

          // If this property has keyframes elsewhere, updating the value at this timestamp
          // must record a keyframe at currentTime so getInterpolatedValue reflects the new value
          if (kfs.length > 0) {
            return setOrUpdateKeyframe(l, prop, currentTimeRef.current, value);
          }

          // No keyframes exist for this property: update base value without creating a keyframe
          return {
            ...l,
            [prop]: value,
          };
        })
      );
    },
    [isAutoKeyframe, pushUndo]
  );

  const toggleKeyframe = useCallback(
    (layerId: string, prop: AnimatableProp) => {
      pushUndo(true);
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== layerId) return layer;
          const kfs = layer.keyframes?.[prop] || [];
          const idx = kfs.findIndex((k) => Math.abs(k.time - currentTimeRef.current) < 0.04);
          if (idx !== -1) {
            return removeKeyframeAtIndex(layer, prop, idx);
          } else {
            const currentVal = getInterpolatedValue(layer, prop, currentTimeRef.current);
            return setOrUpdateKeyframe(layer, prop, currentTimeRef.current, currentVal);
          }
        })
      );
    },
    [pushUndo]
  );

  const addStartAndEndKeyframes = useCallback(
    (
      layerId: string,
      prop: AnimatableProp,
      startVal: number = 0,
      endVal: number = 100,
      durationSec: number = 2.0
    ) => {
      pushUndo(true);
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== layerId) return layer;
          const targetDuration = Math.min(duration, Math.max(0.2, durationSec));
          let updated = setOrUpdateKeyframe(layer, prop, 0, startVal);
          updated = setOrUpdateKeyframe(updated, prop, targetDuration, endVal);
          return updated;
        })
      );
    },
    [duration, pushUndo]
  );

  const keyAllTransformProps = useCallback(
    (layerId: string) => {
      pushUndo(true);
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== layerId) return layer;
          // Use raw keyframed values (not fade/scale/slide/wiggle modulated) so transitions never get baked in
          const tr = getBaseTransformAtTime(layer, currentTimeRef.current);
          let updated = layer;
          (['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity'] as const).forEach(
            (p) => {
              updated = setOrUpdateKeyframe(updated, p, currentTimeRef.current, tr[p]);
            }
          );
          if (layer.shapeType === 'bar') {
            const barVal = getInterpolatedValue(layer, 'barPercentage', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'barPercentage', currentTimeRef.current, barVal);
          } else if (layer.shapeType === 'pathDraw') {
            const pdVal = getInterpolatedValue(layer, 'pathDrawProgress', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'pathDrawProgress', currentTimeRef.current, pdVal);
          } else if (layer.shapeType === 'array') {
            const arrVal = getInterpolatedValue(layer, 'arrayProgress', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'arrayProgress', currentTimeRef.current, arrVal);
          } else if (layer.shapeType === 'cursor') {
            const curVal = getInterpolatedValue(layer, 'cursorProgress', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'cursorProgress', currentTimeRef.current, curVal);
          } else if (layer.shapeType === 'branching') {
            const brVal = getInterpolatedValue(layer, 'branchGrowth', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'branchGrowth', currentTimeRef.current, brVal);
          } else if (layer.shapeType === 'pathFollower') {
            const fVal = getInterpolatedValue(layer, 'followerProgress', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'followerProgress', currentTimeRef.current, fVal);
          } else if (layer.shapeType === 'card') {
            const cVal = getInterpolatedValue(layer, 'cardProgress', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'cardProgress', currentTimeRef.current, cVal);
          } else if (layer.shapeType === 'button') {
            const bVal = getInterpolatedValue(layer, 'buttonProgress', currentTimeRef.current);
            updated = setOrUpdateKeyframe(updated, 'buttonProgress', currentTimeRef.current, bVal);
          }
          return updated;
        })
      );
    },
    [pushUndo]
  );

  const selectKeyframe = useCallback(
    (ref: SelectedKeyframeRef | null, multi: boolean = false) => {
      if (!ref) {
        setSelectedKeyframe(null);
        setSelectedKeyframes([]);
        return;
      }
      if (multi) {
        setSelectedKeyframes((prev) => {
          const exists = prev.some(
            (k) => k.layerId === ref.layerId && k.prop === ref.prop && k.index === ref.index
          );
          if (exists) {
            const filtered = prev.filter(
              (k) => !(k.layerId === ref.layerId && k.prop === ref.prop && k.index === ref.index)
            );
            setSelectedKeyframe(filtered.length > 0 ? filtered[0] : null);
            return filtered;
          } else {
            setSelectedKeyframe(ref);
            return [...prev, ref];
          }
        });
      } else {
        setSelectedKeyframe(ref);
        setSelectedKeyframes([ref]);
      }
    },
    []
  );

  const selectMultipleKeyframes = useCallback((refs: SelectedKeyframeRef[]) => {
    setSelectedKeyframes(refs);
    if (refs.length > 0) {
      setSelectedKeyframe(refs[0]);
    } else {
      setSelectedKeyframe(null);
    }
  }, []);

  const clearSelectedKeyframes = useCallback(() => {
    setSelectedKeyframe(null);
    setSelectedKeyframes([]);
  }, []);

  const deleteSelectedKeyframes = useCallback(() => {
    const targets =
      selectedKeyframes.length > 0
        ? selectedKeyframes
        : selectedKeyframe
          ? [selectedKeyframe]
          : [];
    if (targets.length === 0) return;

    pushUndo(true);

    const grouped = new Map<string, number[]>();
    targets.forEach(({ layerId, prop, index }) => {
      const key = `${layerId}:::${prop}`;
      const list = grouped.get(key) || [];
      list.push(index);
      grouped.set(key, list);
    });

    setLayers((prev) =>
      prev.map((layer) => {
        let updatedKeyframes = { ...layer.keyframes };
        let changed = false;

        (Object.keys(updatedKeyframes) as AnimatableProp[]).forEach((prop) => {
          const key = `${layer.id}:::${prop}`;
          const indices = grouped.get(key);
          if (indices && indices.length > 0) {
            changed = true;
            const sortedIndices = [...new Set(indices)].sort((a, b) => b - a);
            let list = [...(updatedKeyframes[prop] || [])];
            sortedIndices.forEach((idx) => {
              if (idx >= 0 && idx < list.length) {
                list.splice(idx, 1);
              }
            });
            updatedKeyframes[prop] = list;
          }
        });

        if (!changed) return layer;
        return {
          ...layer,
          keyframes: updatedKeyframes,
        };
      })
    );

    setSelectedKeyframe(null);
    setSelectedKeyframes([]);
  }, [selectedKeyframes, selectedKeyframe, pushUndo]);

  const deleteSelectedKeyframe = useCallback(() => {
    deleteSelectedKeyframes();
  }, [deleteSelectedKeyframes]);

  const deleteAllKeyframes = useCallback(
    (layerId: string) => {
      pushUndo(true);
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== layerId) return l;
          const cur = getBaseTransformAtTime(l, currentTimeRef.current);
          // Bake the current value of every other animated property before clearing its track
          const baked: Record<string, number> = {};
          (Object.keys(l.keyframes || {}) as AnimatableProp[]).forEach((prop) => {
            if ((l.keyframes[prop]?.length ?? 0) > 0) {
              baked[prop] = getInterpolatedValue(l, prop, currentTimeRef.current);
            }
          });
          return {
            ...l,
            ...(baked as Partial<Layer>),
            x: Math.round(cur.x),
            y: Math.round(cur.y),
            scaleX: Math.round(cur.scaleX * 100) / 100,
            scaleY: Math.round(cur.scaleY * 100) / 100,
            rotation: Math.round(cur.rotation),
            opacity: Math.round(cur.opacity * 100) / 100,
            keyframes: {},
          };
        })
      );
      setSelectedKeyframe(null);
      setSelectedKeyframes([]);
    },
    [pushUndo]
  );

  const moveKeyframeTime = useCallback(
    (
      layerId: string,
      prop: AnimatableProp,
      index: number,
      newTime: number,
      skipSnapshot: boolean = false
    ) => {
      if (!skipSnapshot) {
        pushUndo(false);
      }
      const rounded = Math.round(newTime * 20) / 20;
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== layerId) return layer;
          const list = [...(layer.keyframes[prop] || [])];
          if (!list[index]) return layer;
          list[index] = { ...list[index], time: rounded };
          list.sort((a, b) => a.time - b.time);
          return {
            ...layer,
            keyframes: {
              ...layer.keyframes,
              [prop]: list,
            },
          };
        })
      );
    },
    [pushUndo]
  );

  const moveMultipleKeyframes = useCallback(
    (
      moves: { layerId: string; prop: AnimatableProp; index: number; newTime: number }[],
      skipSnapshot: boolean = false
    ) => {
      if (moves.length === 0) return;
      if (!skipSnapshot) {
        pushUndo(false);
      }
      setLayers((prev) =>
        prev.map((layer) => {
          const layerMoves = moves.filter((m) => m.layerId === layer.id);
          if (layerMoves.length === 0) return layer;

          let updatedKeyframes = { ...layer.keyframes };
          layerMoves.forEach(({ prop, index, newTime }) => {
            const list = [...(updatedKeyframes[prop] || [])];
            if (list[index]) {
              const rounded = Math.round(newTime * 20) / 20;
              list[index] = { ...list[index], time: rounded };
              list.sort((a, b) => a.time - b.time);
              updatedKeyframes[prop] = list;
            }
          });

          return {
            ...layer,
            keyframes: updatedKeyframes,
          };
        })
      );
    },
    [pushUndo]
  );

  // Becomes true once saved compositions have been restored from localStorage.
  // Until then the sync effect below must NOT write, or it would overwrite the user's
  // saved project with the empty default composition on every page load.
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  // Sync layers & settings to the active composition and persist them.
  // Debounced: serializing every layer (including embedded images) on each drag
  // move was a major source of lag, so we write once edits settle.
  const persistTimerRef = useRef<number | null>(null);
  const flushPersistRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!isHydrated) return;
    const flush = () => {
      persistTimerRef.current = null;
      const activeId = activeCompIdRef.current;
      // Never persist a composition list that doesn't contain the active composition —
      // that state is inconsistent (e.g. mid hot-reload) and writing it would delete the user's work.
      if (!compositionsRef.current.some((c) => c.id === activeId)) return;
      const updated = compositionsRef.current.map((c) =>
        c.id === activeId ? { ...c, layers: layersRef.current, duration: durationRef.current, canvasBg: canvasBgRef.current } : c
      );
      compositionsRef.current = updated;
      // Keep React state in sync so the per-render `compositionsRef.current = compositions`
      // assignment can't roll the ref back to stale layers.
      setCompositions(updated);
      try {
        localStorage.setItem('motionfx_scene_layers', JSON.stringify(layersRef.current));
        localStorage.setItem('motionfx_compositions', JSON.stringify(updated));
      } catch { }
    };
    flushPersistRef.current = flush;
    if (persistTimerRef.current !== null) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(flush, 400);
  }, [layers, duration, canvasBg, isHydrated]);

  // Never lose the last edits when the tab closes
  useEffect(() => {
    const onUnload = () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        flushPersistRef.current();
      }
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  const switchComposition = useCallback(
    (targetId: string) => {
      const currentActiveId = activeCompIdRef.current;
      if (currentActiveId === targetId) return;

      pausePlay();
      pushUndo(true);

      const currentComps = compositionsRef.current;
      // Update leaving composition state
      const updatedComps = currentComps.map((c) =>
        c.id === currentActiveId
          ? { ...c, layers, duration, canvasBg, resolution: canvasResolutionRef.current }
          : c
      );

      const targetComp = updatedComps.find((c) => c.id === targetId);
      if (!targetComp) return;

      setCompositions(updatedComps);
      setActiveCompId(targetId);
      compositionsRef.current = updatedComps;
      activeCompIdRef.current = targetId;

      setLayers(targetComp.layers || []);
      setDurationState(targetComp.duration || 5.0);
      setCanvasBg(targetComp.canvasBg || '#090b10');
      if (targetComp.resolution) {
        setCanvasResolutionState(targetComp.resolution);
        canvasResolutionRef.current = targetComp.resolution;
      }
      publishTime(0, true);
      setSelectedLayerId(targetComp.layers[0]?.id || null);
      setSelectedLayerIdsState([]);
      setSelectedKeyframe(null);

      persistCompositions(updatedComps, targetId);
    },
    [pausePlay, pushUndo, layers, duration, canvasBg, persistCompositions]
  );

  const createBlankComposition = useCallback(
    (name?: string) => {
      pausePlay();
      pushUndo(true);

      const currentActiveId = activeCompIdRef.current;
      const currentComps = compositionsRef.current;

      const updatedComps = currentComps.map((c) =>
        c.id === currentActiveId
          ? { ...c, layers, duration, canvasBg, resolution: canvasResolutionRef.current }
          : c
      );

      const blankCount =
        updatedComps.filter((c) => c.name.toLowerCase().includes('blank')).length + 1;
      const newComp: Composition = {
        id: uid('comp_blank'),
        name: name || `Blank Composition ${blankCount > 1 ? blankCount : ''}`.trim(),
        layers: [],
        duration: 5.0,
        canvasBg: '#090b10',
        resolution: canvasResolutionRef.current,
        createdAt: Date.now(),
      };

      const finalComps = [...updatedComps, newComp];
      setCompositions(finalComps);
      setActiveCompId(newComp.id);
      compositionsRef.current = finalComps;
      activeCompIdRef.current = newComp.id;

      setLayers([]);
      setDurationState(5.0);
      setCanvasBg('#090b10');
      publishTime(0, true);
      setSelectedLayerId(null);
      setSelectedLayerIdsState([]);
      setSelectedKeyframe(null);

      persistCompositions(finalComps, newComp.id);
    },
    [pausePlay, pushUndo, layers, duration, canvasBg, persistCompositions]
  );

  const deleteComposition = useCallback(
    (id: string) => {
      const currentComps = compositionsRef.current;
      if (currentComps.length <= 1) {
        setLayers([]);
        publishTime(0, true);
        setSelectedLayerId(null);
        return;
      }

      const nextComps = currentComps.filter((c) => c.id !== id);
      const activeId = activeCompIdRef.current;

      if (activeId === id) {
        const nextActive = nextComps[0];
        setCompositions(nextComps);
        setActiveCompId(nextActive.id);
        compositionsRef.current = nextComps;
        activeCompIdRef.current = nextActive.id;

        setLayers(nextActive.layers || []);
        setDurationState(nextActive.duration || 5.0);
        setCanvasBg(nextActive.canvasBg || '#090b10');
        publishTime(0, true);
        setSelectedLayerId(nextActive.layers[0]?.id || null);
        persistCompositions(nextComps, nextActive.id);
      } else {
        setCompositions(nextComps);
        compositionsRef.current = nextComps;
        persistCompositions(nextComps, activeId);
      }
    },
    [persistCompositions]
  );

  const renameComposition = useCallback(
    (id: string, name: string) => {
      setCompositions((prev) => {
        const next = prev.map((c) => (c.id === id ? { ...c, name } : c));
        compositionsRef.current = next;
        persistCompositions(next, activeCompIdRef.current);
        return next;
      });
    },
    [persistCompositions]
  );

  // Template Loading (Preserves current composition and opens in dedicated composition)
  const loadTemplate = useCallback(
    (templateId: string, openInNewComp = true) => {
      const tmpl = TEMPLATES.find((item) => item.id === templateId) || TEMPLATES[0];
      pausePlay();
      pushUndo(true);

      const curRes = canvasResolutionRef.current;
      const sx = curRes.width / 800;
      const sy = curRes.height / 450;
      const baseRes: CanvasResolution = { width: 800, height: 450 };
      let newLayers = tmpl.createLayers();
      if (curRes.width !== 800 || curRes.height !== 450) {
        newLayers = newLayers.map((l) => scaleLayerToResolution(l, sx, sy, baseRes, curRes));
      }

      if (openInNewComp) {
        const currentActiveId = activeCompIdRef.current;
        const tmplVersion = tmpl.version ?? 1;

        // Reuse an existing composition only if it was made from this exact template version
        const existingComp = compositionsRef.current.find(
          (c) => c.templateId === tmpl.id && (c.templateVersion ?? 1) === tmplVersion
        );

        if (existingComp) {
          switchComposition(existingComp.id);
          return;
        }

        // Older saved copies of this template are kept (in case they were edited) but renamed
        const currentComps = compositionsRef.current.map((c) =>
          c.templateId === tmpl.id && !c.name.endsWith('(previous)')
            ? { ...c, name: `${c.name} (previous)` }
            : c
        );

        // Save current active composition state first
        const updatedComps = currentComps.map((c) =>
          c.id === currentActiveId
            ? { ...c, layers, duration, canvasBg, resolution: curRes }
            : c
        );

        const newComp: Composition = {
          id: uid('comp_tmpl'),
          name: tmpl.name,
          templateId: tmpl.id,
          templateVersion: tmplVersion,
          layers: newLayers,
          duration: tmpl.duration,
          canvasBg: tmpl.canvasBg,
          resolution: curRes,
          createdAt: Date.now(),
        };

        const finalComps = [...updatedComps, newComp];
        setCompositions(finalComps);
        setActiveCompId(newComp.id);
        compositionsRef.current = finalComps;
        activeCompIdRef.current = newComp.id;

        setLayers(newLayers);
        setDurationState(tmpl.duration);
        setCanvasBg(tmpl.canvasBg);
        publishTime(0, true);
        setSelectedLayerId(newLayers[0]?.id || null);
        setSelectedKeyframe(null);

        persistCompositions(finalComps, newComp.id);
      } else {
        setDurationState(tmpl.duration);
        setCanvasBg(tmpl.canvasBg);
        setLayers(newLayers);
        setSelectedLayerId(newLayers[0]?.id || null);
        setSelectedKeyframe(null);
        publishTime(0, true);
      }
    },
    [pausePlay, pushUndo, layers, duration, canvasBg, switchComposition, persistCompositions]
  );

  /** Opens an AI-generated scene (800×450 design layers) as a new composition. One undo step. */
  const loadGeneratedScene = useCallback(
    (scene: BuiltScene) => {
      pausePlay();
      pushUndo(true);

      const curRes = canvasResolutionRef.current;
      let newLayers = scene.layers;
      if (curRes.width !== 800 || curRes.height !== 450) {
        const baseRes: CanvasResolution = { width: 800, height: 450 };
        newLayers = newLayers.map((l) =>
          scaleLayerToResolution(l, curRes.width / 800, curRes.height / 450, baseRes, curRes)
        );
      }
      scene.fonts.forEach((f) => {
        loadGoogleFont(f).catch(() => undefined);
      });

      const currentActiveId = activeCompIdRef.current;
      const updatedComps = compositionsRef.current.map((c) =>
        c.id === currentActiveId ? { ...c, layers, duration, canvasBg, resolution: curRes } : c
      );
      const newComp: Composition = {
        id: uid('comp_ai'),
        name: scene.name,
        layers: newLayers,
        duration: scene.duration,
        canvasBg: scene.canvasBg,
        resolution: curRes,
        createdAt: Date.now(),
      };

      const finalComps = [...updatedComps, newComp];
      setCompositions(finalComps);
      setActiveCompId(newComp.id);
      compositionsRef.current = finalComps;
      activeCompIdRef.current = newComp.id;

      setLayers(newLayers);
      setDurationState(scene.duration);
      setCanvasBg(scene.canvasBg);
      publishTime(0, true);
      setSelectedLayerId(null);
      setSelectedLayerIdsState([]);
      setSelectedKeyframe(null);

      persistCompositions(finalComps, newComp.id);
    },
    [pausePlay, pushUndo, layers, duration, canvasBg, persistCompositions, publishTime]
  );

  const importTemplateLayer = useCallback(
    (templateLayer: Layer, atTime?: number, atPos?: { x: number; y: number }) => {
      pushUndo(true);
      let clone: Layer = JSON.parse(JSON.stringify(templateLayer));
      clone.id = uid(templateLayer.type || 'tmpl');
      clone.name = `${templateLayer.name} (Template)`;
      clone.parentId = null;
      clone.groupId = null;

      const curRes = canvasResolutionRef.current;
      if (curRes.width !== 800 || curRes.height !== 450) {
        const sx = curRes.width / 800;
        const sy = curRes.height / 450;
        const baseRes: CanvasResolution = { width: 800, height: 450 };
        clone = scaleLayerToResolution(clone, sx, sy, baseRes, curRes);
      }

      if (atPos) {
        const origX = clone.keyframes.x?.[0]?.value ?? clone.x ?? Math.round(curRes.width / 2);
        const origY = clone.keyframes.y?.[0]?.value ?? clone.y ?? Math.round(curRes.height / 2);
        const dx = atPos.x - origX;
        const dy = atPos.y - origY;
        if (clone.x !== undefined) clone.x += dx;
        if (clone.y !== undefined) clone.y += dy;
        clone.keyframes.x?.forEach((k) => (k.value += dx));
        clone.keyframes.y?.forEach((k) => (k.value += dy));
      }

      if (atTime !== undefined && atTime > 0) {
        const allTimes = (['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity'] as const).flatMap(
          (p) => clone.keyframes[p]?.map((k) => k.time) || []
        );
        if (allTimes.length > 0) {
          const minT = Math.min(...allTimes);
          const dt = atTime - minT;
          if (dt > 0) {
            (['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity'] as const).forEach((p) => {
              clone.keyframes[p]?.forEach((k) => (k.time = Math.round((k.time + dt) * 20) / 20));
            });
          }
        }
      }

      setLayers((prev) => [clone, ...prev]);
      setSelectedLayerId(clone.id);
      setSelectedKeyframe(null);
    },
    [pushUndo]
  );

  const importTemplateAsGroup = useCallback(
    (templateId: string, customGroupName?: string) => {
      const tmpl = TEMPLATES.find((t) => t.id === templateId);
      if (!tmpl) return;

      pushUndo(true);
      const rawLayers = tmpl.createLayers();
      const groupId = uid('tmpl_grp');
      const curRes = canvasResolutionRef.current;
      const sx = curRes.width / 800;
      const sy = curRes.height / 450;
      const baseRes: CanvasResolution = { width: 800, height: 450 };

      let sumX = 0;
      let sumY = 0;
      let count = 0;

      const idMap = new Map<string, string>();
      rawLayers.forEach((l) => idMap.set(l.id, uid(l.type || 'tmpl_layer')));
      const scaledClones: Layer[] = rawLayers.map((l) => {
        let clone: Layer = JSON.parse(JSON.stringify(l));
        clone.id = idMap.get(l.id)!;
        if (clone.parentId && idMap.has(clone.parentId)) clone.parentId = idMap.get(clone.parentId)!;
        if (clone.groupId && idMap.has(clone.groupId)) clone.groupId = idMap.get(clone.groupId)!;
        if (clone.cardItems) {
          clone.cardItems = clone.cardItems.map((it) =>
            it.sourceLayerId && idMap.has(it.sourceLayerId) ? { ...it, sourceLayerId: idMap.get(it.sourceLayerId)! } : it
          );
        }
        if (clone.followerLayerIds) {
          clone.followerLayerIds = clone.followerLayerIds.map((id) => idMap.get(id) ?? id);
        }
        if (curRes.width !== 800 || curRes.height !== 450) {
          clone = scaleLayerToResolution(clone, sx, sy, baseRes, curRes);
        }
        if (!clone.parentId) {
          const firstX = clone.keyframes.x?.[0]?.value ?? clone.x ?? 400;
          const firstY = clone.keyframes.y?.[0]?.value ?? clone.y ?? 225;
          sumX += firstX;
          sumY += firstY;
          count++;
        }
        return clone;
      });

      const avgX = count > 0 ? Math.round(sumX / count) : Math.round(curRes.width / 2);
      const avgY = count > 0 ? Math.round(sumY / count) : Math.round(curRes.height / 2);

      const groupLayer: Layer = {
        id: groupId,
        name: customGroupName || `[Group] ${tmpl.name}`,
        type: 'group',
        isGroup: true,
        expanded: true,
        visible: true,
        width: Math.round(320 * sx),
        height: Math.round(220 * sy),
        fill: 'transparent',
        stroke: '#8b5cf6',
        borderWidth: 1.5,
        borderRadius: 8,
        borderStyle: 'dashed',
        animateDash: false,
        easing: 'easeOutCubic',
        keyframes: {
          x: [{ time: 0, value: avgX }],
          y: [{ time: 0, value: avgY }],
          scaleX: [{ time: 0, value: 1 }],
          scaleY: [{ time: 0, value: 1 }],
          rotation: [{ time: 0, value: 0 }],
          opacity: [{ time: 0, value: 1 }],
        },
      };

      const memberLayers = scaledClones.map((l) => {
        // Layers parented inside the template keep their local offsets and parent
        if (l.parentId) return { ...l, groupId };
        const adjustedKeyframes = { ...l.keyframes };
        if (adjustedKeyframes.x) {
          adjustedKeyframes.x = adjustedKeyframes.x.map((k) => ({
            ...k,
            value: Math.round(k.value - avgX),
          }));
        }
        if (adjustedKeyframes.y) {
          adjustedKeyframes.y = adjustedKeyframes.y.map((k) => ({
            ...k,
            value: Math.round(k.value - avgY),
          }));
        }

        return {
          ...l,
          ...(typeof l.x === 'number' ? { x: Math.round(l.x - avgX) } : {}),
          ...(typeof l.y === 'number' ? { y: Math.round(l.y - avgY) } : {}),
          parentId: groupId,
          groupId: groupId,
          keyframes: adjustedKeyframes,
        };
      });

      setLayers((prev) => [groupLayer, ...memberLayers, ...prev]);
      setSelectedLayerId(groupId);
      setSelectedLayerIdsState([groupId]);
      setSelectedKeyframe(null);
    },
    [pushUndo]
  );

  const importAllTemplatesAsGroups = useCallback(() => {
    pushUndo(true);
    // Reverse so first template is at top of stack
    const reversed = [...TEMPLATES].reverse();
    reversed.forEach((tmpl) => {
      importTemplateAsGroup(tmpl.id);
    });
  }, [pushUndo, importTemplateAsGroup]);

  const addCustomShapeLayer = useCallback(
    (shape: {
      name: string;
      pathData: string;
      width: number;
      height: number;
      fill: string;
      stroke: string;
      borderWidth?: number;
    }) => {
      pushUndo(true);
      const curRes = canvasResolutionRef.current;
      const newLayer: Layer = {
        id: uid('custom_shape'),
        name: shape.name || 'Custom Shape',
        type: 'shape',
        shapeType: 'custom',
        pathData: shape.pathData,
        visible: true,
        width: Math.max(20, Math.round(shape.width)),
        height: Math.max(20, Math.round(shape.height)),
        fill: shape.fill || '#6366f1',
        stroke: shape.stroke || '#ffffff',
        borderWidth: shape.borderWidth ?? 2,
        borderRadius: 0,
        borderStyle: 'solid',
        animateDash: false,
        easing: 'easeOutCubic',
        x: Math.round(curRes.width / 2),
        y: Math.round(curRes.height / 2),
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
        },
      };

      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setSelectedLayerIdsState([newLayer.id]);
      setSelectedKeyframe(null);
    },
    [pushUndo]
  );

  const clearScene = useCallback(() => {
    pushUndo(true);
    pausePlay();
    setLayers([]);
    setSelectedLayerId(null);
    setSelectedKeyframe(null);
    publishTime(0, true);
  }, [pausePlay, pushUndo]);

  // Video Export (Supports 60 FPS, 120 FPS, and Custom Framerates)
  const startExport = useCallback(async (customFps?: number) => {
    const canvas = canvasRef.current;
    if (!canvas || layers.length === 0) return;

    const targetFps = customFps || exportFps || 60;

    pausePlay();
    setSelectedKeyframe(null);
    exporterRef.current = new VideoExporter();

    setExportProgress({
      isExporting: true,
      progress: 0,
      currentSec: 0,
      totalSec: duration,
      fps: targetFps,
    });

    try {
      await exporterRef.current.exportVideo({
        canvas,
        layers,
        duration,
        canvasBg,
        fps: targetFps,
        format: exportFormat,
        onProgress: (pct, cur, total, streamFps) => {
          setExportProgress({
            isExporting: true,
            progress: pct,
            currentSec: cur,
            totalSec: total,
            fps: streamFps || targetFps,
          });
        },
        onComplete: () => {
          setExportProgress({
            isExporting: false,
            progress: 100,
            currentSec: duration,
            totalSec: duration,
            fps: targetFps,
          });
          publishTime(0, true);
        },
        onError: (err) => {
          console.error('Export error:', err);
          setExportProgress({
            isExporting: false,
            progress: 0,
            currentSec: 0,
            totalSec: 0,
            fps: targetFps,
          });
          alert('Failed to export video: ' + err.message);
        },
      });
    } catch (e: unknown) {
      console.error(e);
      setExportProgress({
        isExporting: false,
        progress: 0,
        currentSec: 0,
        totalSec: 0,
        fps: targetFps,
      });
    }
  }, [layers, duration, canvasBg, exportFps, exportFormat, pausePlay]);

  const cancelExport = useCallback(() => {
    if (exporterRef.current) {
      exporterRef.current.cancel();
      setExportProgress((prev) => ({
        isExporting: false,
        progress: 0,
        currentSec: 0,
        totalSec: 0,
        fps: prev.fps || 60,
      }));
    }
  }, []);

  // File System State & Methods
  const fileHandleRef = useRef<any>(null);
  const [projectFileName, setProjectFileName] = useState<string>('Untitled Animation');
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<number | null>(null);
  const [isSavingProject, setIsSavingProject] = useState<boolean>(false);
  const [fileStatusMessage, setFileStatusMessage] = useState<{
    text: string;
    type: 'success' | 'info' | 'error';
  } | null>(null);

  // Auto-dismiss status message after 3.5s
  useEffect(() => {
    if (!fileStatusMessage) return;
    const timer = setTimeout(() => setFileStatusMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [fileStatusMessage]);

  const saveProject = useCallback(
    async (saveAs: boolean = false): Promise<boolean> => {
      try {
        setIsSavingProject(true);
        const projectData = buildProjectJSON({
          projectName: projectFileName || activeCompositionName || 'Untitled Animation',
          layers,
          duration,
          fps: exportFps,
          canvasResolution,
          canvasBg,
          compositions,
          activeCompositionId: activeCompId,
        });

        // Embed imported videos so the project opens with them anywhere (capped to keep files sane)
        const skipped = await embedVideoAssets(projectData, [layers, ...compositions.map((c) => c.layers)]);
        if (skipped.length) {
          alert(
            `These videos are too large to embed in the project file and were left out: ${skipped.join(', ')}.\n` +
              'They stay available in this browser. Keep the original files to re-import them elsewhere.'
          );
        }

        const result = await saveProjectToFile(projectData, fileHandleRef.current, saveAs);

        if (result.aborted) {
          setIsSavingProject(false);
          return false;
        }

        if (result.success) {
          if (result.handle) {
            fileHandleRef.current = result.handle;
          }
          if (result.fileName) {
            setProjectFileName(
              result.fileName.replace(/\.motionfx\.json$/i, '').replace(/\.json$/i, '')
            );
          }
          setLastSavedTimestamp(Date.now());
          setFileStatusMessage({
            type: 'success',
            text: `Project saved as "${result.fileName}"`,
          });
          setIsSavingProject(false);
          return true;
        } else {
          setFileStatusMessage({
            type: 'error',
            text: result.error || 'Failed to save project',
          });
          setIsSavingProject(false);
          return false;
        }
      } catch (err: any) {
        setFileStatusMessage({
          type: 'error',
          text: err?.message || 'Error saving project',
        });
        setIsSavingProject(false);
        return false;
      }
    },
    [
      projectFileName,
      activeCompositionName,
      layers,
      duration,
      exportFps,
      canvasResolution,
      canvasBg,
      compositions,
      activeCompId,
    ]
  );

  const openProject = useCallback(
    async (fileInput?: File): Promise<boolean> => {
      try {
        const result = await openProjectFromFile(fileInput);

        if (result.aborted) {
          return false;
        }

        if (result.success && result.projectData) {
          const data = result.projectData;
          // Restore embedded videos into this browser's asset store before layers reference them
          await restoreVideoAssets(data);
          pushUndo(true);

          if (result.handle) {
            fileHandleRef.current = result.handle;
          }
          if (result.fileName) {
            setProjectFileName(
              result.fileName.replace(/\.motionfx\.json$/i, '').replace(/\.json$/i, '')
            );
          } else if (data.projectName) {
            setProjectFileName(data.projectName);
          }

          // Apply layers
          setLayers(data.layers);

          // Apply duration
          if (typeof data.duration === 'number' && data.duration > 0) {
            setDurationState(data.duration);
          }

          // Apply resolution
          if (data.canvasResolution?.width && data.canvasResolution?.height) {
            setCanvasResolutionState(data.canvasResolution);
          }

          // Apply canvas background
          if (data.canvasBg) {
            setCanvasBg(data.canvasBg);
          }

          // Apply FPS
          if (typeof data.fps === 'number' && data.fps > 0) {
            setExportFpsState(data.fps);
          }

          // Apply compositions if available
          if (Array.isArray(data.compositions) && data.compositions.length > 0) {
            setCompositions(data.compositions);
          }
          if (data.activeCompositionId) {
            setActiveCompId(data.activeCompositionId);
          }

          // Reset playhead & clear selection
          setCurrentTime(0);
          clearSelectedLayers();
          setLastSavedTimestamp(Date.now());

          setFileStatusMessage({
            type: 'success',
            text: `Opened "${result.fileName || data.projectName}" (${data.layers.length} layers)`,
          });

          return true;
        } else {
          setFileStatusMessage({
            type: 'error',
            text: result.error || 'Failed to open project file',
          });
          return false;
        }
      } catch (err: any) {
        setFileStatusMessage({
          type: 'error',
          text: err?.message || 'Error opening project file',
        });
        return false;
      }
    },
    [pushUndo, clearSelectedLayers, setCanvasBg]
  );

  const exportAnimationJSONFile = useCallback(() => {
    const projectData = buildProjectJSON({
      projectName: projectFileName || activeCompositionName || 'Untitled Animation',
      layers,
      duration,
      fps: exportFps,
      canvasResolution,
      canvasBg,
      compositions,
      activeCompositionId: activeCompId,
    });
    exportAnimationJSON(projectData);
    setFileStatusMessage({
      type: 'info',
      text: 'Exported animation JSON successfully',
    });
  }, [
    projectFileName,
    activeCompositionName,
    layers,
    duration,
    exportFps,
    canvasResolution,
    canvasBg,
    compositions,
    activeCompId,
  ]);

  // Global File Keyboard Shortcuts: Ctrl+S (Save), Ctrl+Shift+S (Save As), Ctrl+O (Open)
  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      if (!isCmdOrCtrl) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        if (e.shiftKey) {
          saveProject(true);
        } else {
          saveProject(false);
        }
      } else if (e.key === 'o' || e.key === 'O') {
        if (!isTyping) {
          e.preventDefault();
          openProject();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [saveProject, openProject]);

  // Initialize scene layers: restore from localStorage if present, or load Bento Grid on first visit
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Restore saved resolution if available
    let activeRes: CanvasResolution = { width: 800, height: 450 };
    const savedRes = localStorage.getItem('motionfx_canvas_resolution');
    if (savedRes) {
      try {
        const parsed = JSON.parse(savedRes);
        if (parsed && typeof parsed.width === 'number' && typeof parsed.height === 'number') {
          activeRes = parsed;
          setCanvasResolutionState(parsed);
        }
      } catch (err) {
        console.warn('Failed to parse saved canvas resolution:', err);
      }
    }

    // Restore saved duration if available
    const savedDur = localStorage.getItem('motionfx_duration');
    if (savedDur) {
      const parsedDur = parseFloat(savedDur);
      if (!isNaN(parsedDur) && parsedDur >= 0.5 && parsedDur <= 300) {
        setDurationState(parsedDur);
      }
    }

    let initialLayers: Layer[] = [];
    let initialDuration = 5.0;
    let initialBg = '#090b10';

    // Load saved compositions or default to a single Blank Composition
    const savedCompsRaw = localStorage.getItem('motionfx_compositions');
    const savedActiveId = localStorage.getItem('motionfx_active_comp_id');

    let loadedComps: Composition[] = [];
    if (savedCompsRaw) {
      try {
        const parsed = JSON.parse(savedCompsRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          loadedComps = parsed;
        }
      } catch (err) {
        console.error('Failed to parse saved compositions:', err);
      }
    }

    if (loadedComps.length === 0) {
      // DEFAULT TO A CLEAN BLANK COMPOSITION (User starts with empty canvas)
      loadedComps = [
        {
          id: 'comp_default',
          name: 'Blank Composition',
          layers: [],
          duration: 5.0,
          canvasBg: '#090b10',
          resolution: activeRes,
          createdAt: Date.now(),
        },
      ];
    }

    setCompositions(loadedComps);
    compositionsRef.current = loadedComps;

    const targetActiveId =
      savedActiveId && loadedComps.some((c) => c.id === savedActiveId)
        ? savedActiveId
        : loadedComps[0].id;

    setActiveCompId(targetActiveId);
    activeCompIdRef.current = targetActiveId;

    const activeComp = loadedComps.find((c) => c.id === targetActiveId) || loadedComps[0];
    initialLayers = activeComp.layers || [];
    initialDuration = activeComp.duration || 5.0;
    initialBg = activeComp.canvasBg || '#090b10';

    setDurationState(initialDuration);
    setCanvasBg(initialBg);

    // Check if user exported a custom shape from /builder
    let selectedId = initialLayers[0]?.id || null;
    const importedRaw = localStorage.getItem('motionfx_import_shape');

    if (importedRaw) {
      try {
        const item = JSON.parse(importedRaw);
        if (item && item.pathData) {
          const sx = activeRes.width / 800;
          const sy = activeRes.height / 450;
          const us = Math.sqrt(sx * sy);
          const customLayer: Layer = {
            id: uid('custom_shape'),
            name: item.name || 'Merged Custom Vector',
            type: 'shape',
            shapeType: 'custom',
            pathData: scaleSvgPath(item.pathData, us, us),
            visible: true,
            width: Math.max(40, Math.round((item.width || 180) * us)),
            height: Math.max(40, Math.round((item.height || 180) * us)),
            fill: item.fill || '#6366f1',
            stroke: item.stroke || '#ffffff',
            borderWidth: Math.max(1, Math.round(3 * us)),
            borderRadius: 0,
            borderStyle: 'solid',
            animateDash: false,
            easing: 'easeOutCubic',
            x: Math.round(activeRes.width / 2),
            y: Math.round(activeRes.height / 2),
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
            },
          };

          initialLayers = [customLayer, ...initialLayers];
          selectedId = customLayer.id;
          localStorage.removeItem('motionfx_import_shape');
        }
      } catch (err) {
        console.error('Failed to parse imported custom shape:', err);
      }
    }

    setLayers(initialLayers);
    setSelectedLayerId(selectedId);
    setSelectedKeyframe(null);
    publishTime(0, true);
    localStorage.setItem('motionfx_scene_layers', JSON.stringify(initialLayers));
    setIsHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  return (
    <MotionContext.Provider
      value={{
        layers,
        duplicateSelectedLayers,
        copySelectedLayers,
        pasteLayers,
        hasClipboard,
        nudgeSelectedLayers,
        toggleLayerLock,
        stepFrame,
        applyMotionPreset,
        setKeyframeEasing,
        selectedLayerId,
        editingTextLayerId,
        setEditingTextLayerId,
        selectedLayerIds,
        selectedLayer,
        selectedKeyframe,
        currentTime,
        duration,
        isPlaying,
        isLooping,
        canvasBg,
        showGuides,
        canvasResolution,
        setCanvasResolution,
        isResolutionModalOpen,
        setIsResolutionModalOpen,
        exportProgress,
        canvasRef,
        addShape,
        addCustomShape,
        addText,
        addAudio,
        addImage,
        addVideo,
        addSticker,
        selectLayer,
        selectMultipleLayers,
        selectAllLayers,
        clearSelectedLayers,
        updateLayer,
        deleteLayer,
        deleteLayersBatch,
        duplicateLayer,
        reorderLayer,
        toggleLayerVisibility,
        trimLayer,
        moveLayerTime,
        splitLayerAtCurrentTime,
        trimLayerInToCurrentTime,
        trimLayerOutToCurrentTime,
        toggleFadeInOut,
        toggleScaleInOut,
        setLayerParent,
        parentLayersTo,
        createGroup,
        addLayersToGroup,
        removeLayersFromGroup,
        ungroupLayer,
        toggleGroupExpand,
        reorderLayersBatch,
        isAutoKeyframe,
        toggleAutoKeyframe,
        setIsAutoKeyframe,
        selectedKeyframes,
        selectMultipleKeyframes,
        clearSelectedKeyframes,
        setAnimPropValue,
        toggleKeyframe,
        addStartAndEndKeyframes,
        keyAllTransformProps,
        selectKeyframe,
        deleteSelectedKeyframe,
        deleteSelectedKeyframes,
        deleteAllKeyframes,
        moveKeyframeTime,
        moveMultipleKeyframes,
        setCurrentTime,
        setDuration,
        togglePlay,
        pausePlay,
        stopPlay,
        toggleLoop,
        seekToStart,
        setCanvasBg,
        setShowGuides,
        isSnappingEnabled,
        setIsSnappingEnabled,
        toggleSnapping,
        mergeSelectedLayers,
        addCustomPenShape,
        compositions,
        activeCompositionId: activeCompId,
        activeCompositionName,
        createBlankComposition,
        switchComposition,
        deleteComposition,
        renameComposition,
        loadTemplate,
        loadGeneratedScene,
        importTemplateLayer,
        importTemplateAsGroup,
        importAllTemplatesAsGroups,
        clearScene,
        isBuildShapeModalOpen,
        setIsBuildShapeModalOpen,
        addCustomShapeLayer,
        exportFps,
        setExportFps,
        exportFormat,
        setExportFormat,
        isExportSettingsOpen,
        setIsExportSettingsOpen,
        startExport,
        cancelExport,
        // File System & Project Serialization
        projectFileName,
        setProjectFileName,
        isSavingProject,
        lastSavedTimestamp,
        fileStatusMessage,
        saveProject,
        openProject,
        exportAnimationJSONFile,
        undo,
        redo,
        canUndo: undoStack.length > 0,
        canRedo: redoStack.length > 0,
        historyStepCount: undoStack.length,
        recordSnapshot,
        requestRender,
      }}
    >
      <TimeStoreContext.Provider value={timeStore}>{children}</TimeStoreContext.Provider>
    </MotionContext.Provider>
  );
}

/**
 * Live playhead time, updated every frame (including during playback) without
 * re-rendering the rest of the app. Use for the playhead, time readouts and other
 * cheap components; `useMotion().currentTime` is a throttled copy that freezes while playing.
 */
export function useLiveTime(): number {
  const store = useContext(TimeStoreContext);
  if (!store) throw new Error('useLiveTime must be used within a MotionProvider');
  return useSyncExternalStore(store.subscribe, store.get, () => 0);
}

export function useMotion(): MotionContextType {
  const context = useContext(MotionContext);
  if (!context) {
    throw new Error('useMotion must be used within a MotionProvider');
  }
  return context;
}
