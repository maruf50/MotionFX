import { Layer } from '@/types/motion';

/**
 * Shared render context so nested renderers (e.g. cards that display other scene layers)
 * can look up and draw layers without importing the engine (avoids a circular import).
 */
let sceneLayers: Layer[] = [];
let sceneLayerMap: Map<string, Layer> | null = null;
let nestDepth = 0;
let sceneDuration = 5;

export function setSceneDuration(d: number) {
  sceneDuration = d;
}
export function getSceneDuration() {
  return sceneDuration;
}

type IsolatedDrawer = (ctx: CanvasRenderingContext2D, layer: Layer, time: number, totalDuration: number) => void;
type DimensionGetter = (ctx: CanvasRenderingContext2D, layer: Layer) => { width: number; height: number };
let drawIsolated: IsolatedDrawer | null = null;
let getDims: DimensionGetter | null = null;

export function setSceneLayers(layers: Layer[]) {
  if (layers !== sceneLayers) {
    sceneLayers = layers;
    sceneLayerMap = null;
  }
}

export function getSceneLayers(): Layer[] {
  return sceneLayers;
}

export function getSceneLayer(id: string): Layer | undefined {
  if (!sceneLayerMap) sceneLayerMap = new Map(sceneLayers.map((l) => [l.id, l]));
  return sceneLayerMap.get(id);
}

export function registerLayerDrawer(drawer: IsolatedDrawer, dims: DimensionGetter) {
  drawIsolated = drawer;
  getDims = dims;
}

export function getRegisteredDimensions(ctx: CanvasRenderingContext2D, layer: Layer) {
  return getDims ? getDims(ctx, layer) : { width: layer.width || 100, height: layer.height || 100 };
}

/**
 * Draws `layer` centred at the current origin with its own animated scale/rotation/opacity/FX,
 * ignoring its canvas position. Nesting is capped so a card can't recursively contain itself.
 */
export function drawNestedLayer(ctx: CanvasRenderingContext2D, layer: Layer, time: number, totalDuration: number) {
  if (!drawIsolated || nestDepth >= 3) return;
  nestDepth++;
  try {
    drawIsolated(ctx, layer, time, totalDuration);
  } finally {
    nestDepth--;
  }
}
