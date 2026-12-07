import { Layer, TransformState } from '@/types/motion';
import { getLayerWorldTransformAtTime, getLayerTransformAtTime } from '../keyframes/evaluator';
import { setSceneLayers, setSceneDuration, registerLayerDrawer, getSceneLayers, getSceneLayer } from './registry';
import { renderShapeLayer } from './shapes';
import { renderTextLayer, getTextLines } from './text';
import { renderImageLayer } from './media';
import { renderVideoLayer } from './video';
import { getBranchEndpoints } from './branching';
import { measureTimer } from './timer';
import { applyLayerFilter } from './filters';
import { resolveColorOrGradient } from './gradients';
import { buildCanvasFontString } from '../fonts/googleFonts';

export interface RenderOptions {
  canvasBg: string;
  showGuides: boolean;
  selectedLayerId: string | null;
  hideSelectionGizmo?: boolean;
  onImageLoad?: () => void;
  editingTextLayerId?: string | null;
}

/**
 * Returns estimated width and height of any layer for bounding box calculation.
 */
export function getLayerDimensions(
  ctx: CanvasRenderingContext2D,
  layer: Layer
): { width: number; height: number } {
  if (layer.type === 'audio') {
    return { width: 0, height: 0 };
  }
  if (layer.type === 'text') {
    const fontSize = layer.fontSize || 48;
    ctx.save();
    ctx.font = buildCanvasFontString(layer.fontFamily, fontSize, layer.fontWeight, layer.fontStyle);
    const spacing = layer.letterSpacing ?? 0;
    const lines = getTextLines(layer);
    let maxW = 0;
    lines.forEach((ln) => {
      const w = ctx.measureText(ln).width + Math.max(0, ln.length - 1) * spacing;
      if (w > maxW) maxW = w;
    });
    ctx.restore();
    const lh = fontSize * (layer.lineHeight ?? 1.25);
    return {
      width: Math.max(80, maxW),
      height: Math.max(fontSize * 1.25, lh * lines.length),
    };
  }
  if (layer.shapeType === 'line') {
    return {
      width: layer.width || 200,
      height: Math.max(16, layer.borderWidth * 2),
    };
  }
  if (layer.shapeType === 'bar') {
    if (layer.barShape === 'radial') {
      const sz = Math.max(layer.width || 140, layer.height || 140);
      return { width: sz, height: sz };
    }
    return {
      width: layer.width || 260,
      height: layer.height || 36,
    };
  }
  if (layer.shapeType === 'timer') {
    return measureTimer(ctx, layer);
  }
  if (layer.shapeType === 'branching') {
    const totalW = (layer.branchTrunkLength || 50) + (layer.branchLength || 130) + (layer.branchEndSize || 8) * 2;
    const totalH = (layer.branchSpread || 140) + (layer.branchEndSize || 8) * 2;
    return {
      width: Math.max(layer.width || 260, totalW),
      height: Math.max(layer.height || 160, totalH),
    };
  }
  if (layer.shapeType === 'array') {
    const cols = Math.max(1, layer.arrayCols ?? 5);
    const rows = Math.max(1, layer.arrayRows ?? 4);
    const itemSize = Math.max(6, layer.arrayItemSize ?? 22);
    const gap = Math.max(1, layer.arrayGap ?? 14);
    const totalW = cols * itemSize + (cols - 1) * gap;
    const totalH = rows * itemSize + (rows - 1) * gap;
    return {
      width: Math.max(40, totalW),
      height: Math.max(40, totalH),
    };
  }
  if (
    layer.shapeType === 'custom' ||
    layer.shapeType === 'pathFollower' ||
    (layer.shapeType === 'pathDraw' && layer.pathDrawType === 'custom') ||
    (layer.shapeType === 'cursor' && layer.cursorPathMode === 'customPath')
  ) {
    if (layer.pathPoints && layer.pathPoints.length >= 2) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      layer.pathPoints.forEach(p => {
        minX = Math.min(minX, p.x, p.cp1x ?? p.x, p.cp2x ?? p.x);
        minY = Math.min(minY, p.y, p.cp1y ?? p.y, p.cp2y ?? p.y);
        maxX = Math.max(maxX, p.x, p.cp1x ?? p.x, p.cp2x ?? p.x);
        maxY = Math.max(maxY, p.y, p.cp1y ?? p.y, p.cp2y ?? p.y);
      });
      const pad = (layer.followerSize || 22) * 2;
      return {
        width: Math.max(80, (maxX - minX) + pad),
        height: Math.max(60, (maxY - minY) + pad),
      };
    }
    return {
      width: layer.width || 340,
      height: layer.height || 160,
    };
  }
  return {
    width: layer.width || 120,
    height: layer.height || 120,
  };
}

/**
 * Main engine render function.
 */
export function renderSceneAtTime(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  layers: Layer[],
  time: number,
  totalDuration: number,
  options: RenderOptions
) {
  setSceneLayers(layers);
  setSceneDuration(totalDuration);
  // 1. Background
  ctx.save();
  ctx.fillStyle = resolveColorOrGradient(ctx, options.canvasBg || '#090b10', 0, 0, canvasWidth, canvasHeight);
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // 2. Subtle Studio Grid & Center Marks if enabled & not exporting
  if (options.showGuides && !options.hideSelectionGizmo) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    const step = 50;
    for (let x = step; x < canvasWidth; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvasHeight);
      ctx.stroke();
    }
    for (let y = step; y < canvasHeight; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvasWidth, y);
      ctx.stroke();
    }

    // Center crosshair guides
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.2)';
    ctx.beginPath();
    ctx.moveTo(canvasWidth / 2, 0);
    ctx.lineTo(canvasWidth / 2, canvasHeight);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, canvasHeight / 2);
    ctx.lineTo(canvasWidth, canvasHeight / 2);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Render Layers from bottom of stack to top (reverse array so index 0 is foreground)
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible || layer.type === 'audio' || layer.type === 'group') continue;
    // A hidden parent / group hides everything inside it
    if (layer.parentId && isHiddenByAncestor(layer)) continue;
    // Check timeline in/out bounds (After Effects style)
    if (typeof layer.startTime === 'number' && time < layer.startTime) continue;
    if (typeof layer.endTime === 'number' && time > layer.endTime) continue;

    // Use hierarchical world transform
    const tr = getLayerWorldTransformAtTime(layer, layers, time);
    if (tr.opacity <= 0.001) continue;

    // Skip canvas text rendering during inline editing to allow native HTML input with blinking caret
    if (layer.type === 'text' && options.editingTextLayerId && options.editingTextLayerId === layer.id) {
      continue;
    }

    drawEchoTrail(ctx, layer, layers, time, totalDuration, options.onImageLoad);
    drawLayerWithTransform(ctx, layer, time, totalDuration, tr, options.onImageLoad);
  }

  // 4. Draw Selection Gizmo Outline if a layer is selected and gizmos are visible
  if (!options.hideSelectionGizmo && options.selectedLayerId) {
    const selected = layers.find(l => l.id === options.selectedLayerId);
    if (selected && selected.visible && selected.type !== 'audio') {
      // Don't show selection gizmo if layer is trimmed out at the current time
      const isLayerActiveAtTime =
        (typeof selected.startTime !== 'number' || time >= selected.startTime) &&
        (typeof selected.endTime !== 'number' || time <= selected.endTime);
      if (!isLayerActiveAtTime) {
        return;
      }
      const isEditingText = Boolean(options.editingTextLayerId && options.editingTextLayerId === selected.id);
      const tr = getLayerWorldTransformAtTime(selected, layers, time);
      const dims = getLayerDimensions(ctx, selected);

      // Keep gizmo ratio and physical screen size constant across all resolutions (vertical, horizontal, square, 4k)
      const canvas = ctx.canvas;
      let gizmoScale = 1;
      if (canvas && typeof canvas.getBoundingClientRect === 'function') {
        const rect = canvas.getBoundingClientRect();
        if (rect.height > 0) {
          gizmoScale = canvasHeight / rect.height;
        } else {
          gizmoScale = Math.max(1, canvasHeight / 540);
        }
      } else {
        gizmoScale = Math.max(1, canvasHeight / 540);
      }

      const pad = 8 * gizmoScale;
      const hw = (dims.width * Math.abs(tr.scaleX)) / 2 + pad;
      const hh = (dims.height * Math.abs(tr.scaleY)) / 2 + pad;

      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate((tr.rotation * Math.PI) / 180);

      // Dashed bounding rectangle (crisp 1:1 pixel scale, never stretched or thickened)
      ctx.strokeStyle = isEditingText ? 'rgba(168, 85, 247, 0.7)' : '#6366f1';
      ctx.lineWidth = 1.5 * gizmoScale;
      ctx.setLineDash([5 * gizmoScale, 4 * gizmoScale]);
      ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
      ctx.setLineDash([]);

      // If actively editing text inline, hide rotation knob and scale handles so input text is unobstructed
      if (!isEditingText) {
        // 1. Rotation Stem Line and Rotation Handle Knob (Above top edge)
        const rotStemLength = 28 * gizmoScale;
        const rotY = -hh - rotStemLength;

        ctx.strokeStyle = '#818cf8';
        ctx.lineWidth = 1.5 * gizmoScale;
        ctx.beginPath();
        ctx.moveTo(0, -hh);
        ctx.lineTo(0, rotY);
        ctx.stroke();

        // Rotation Knob Circle (true circle of constant radius)
        const rRad = 7 * gizmoScale;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#4f46e5';
        ctx.lineWidth = 2 * gizmoScale;
        ctx.beginPath();
        ctx.arc(0, rotY, rRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Rotation Knob Center Accent
        ctx.fillStyle = '#6366f1';
        ctx.beginPath();
        ctx.arc(0, rotY, 2.8 * gizmoScale, 0, Math.PI * 2);
        ctx.fill();

        // 2. Eight Scale Handles (4 Corners + 4 Edge Midpoints)
        const hs = 6 * gizmoScale; // handle half-size
        const scaleHandles = [
          // Corners
          { x: -hw, y: -hh, isCorner: true },
          { x: hw, y: -hh, isCorner: true },
          { x: hw, y: hh, isCorner: true },
          { x: -hw, y: hh, isCorner: true },
          // Edges
          { x: 0, y: -hh, isCorner: false },
          { x: hw, y: 0, isCorner: false },
          { x: 0, y: hh, isCorner: false },
          { x: -hw, y: 0, isCorner: false },
        ];

        scaleHandles.forEach(({ x, y, isCorner }) => {
          ctx.fillStyle = isCorner ? '#ffffff' : '#e0e7ff';
          ctx.strokeStyle = isCorner ? '#4338ca' : '#6366f1';
          ctx.lineWidth = 1.5 * gizmoScale;
          ctx.fillRect(x - hs, y - hs, hs * 2, hs * 2);
          ctx.strokeRect(x - hs, y - hs, hs * 2, hs * 2);
        });
      }

      // 3. Center Anchor Indicator
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 0, 4 * gizmoScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1 * gizmoScale;
      ctx.stroke();

      // If path follower, custom path draw, custom path cursor, or custom pen shape, render interactive anchor points & control handles
      if (
        (selected.shapeType === 'custom' ||
          selected.shapeType === 'pathFollower' ||
          (selected.shapeType === 'pathDraw' && selected.pathDrawType === 'custom') ||
          (selected.shapeType === 'cursor' && selected.cursorPathMode === 'customPath')) &&
        selected.pathPoints
      ) {
        selected.pathPoints.forEach((p) => {
          const px = p.x * tr.scaleX;
          const py = p.y * tr.scaleY;
          // cp1 line & handle
          if (p.cp1x !== undefined && p.cp1y !== undefined) {
            const cp1x = p.cp1x * tr.scaleX;
            const cp1y = p.cp1y * tr.scaleY;
            ctx.strokeStyle = 'rgba(236, 72, 153, 0.7)';
            ctx.lineWidth = 1.2 * gizmoScale;
            ctx.setLineDash([2.5 * gizmoScale, 2.5 * gizmoScale]);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(cp1x, cp1y);
            ctx.stroke();

            ctx.fillStyle = '#ec4899';
            ctx.setLineDash([]);
            const chs = 4 * gizmoScale;
            ctx.fillRect(cp1x - chs, cp1y - chs, chs * 2, chs * 2);
          }
          // cp2 line & handle
          if (p.cp2x !== undefined && p.cp2y !== undefined) {
            const cp2x = p.cp2x * tr.scaleX;
            const cp2y = p.cp2y * tr.scaleY;
            ctx.strokeStyle = 'rgba(236, 72, 153, 0.7)';
            ctx.lineWidth = 1.2 * gizmoScale;
            ctx.setLineDash([2.5 * gizmoScale, 2.5 * gizmoScale]);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(cp2x, cp2y);
            ctx.stroke();

            ctx.fillStyle = '#ec4899';
            ctx.setLineDash([]);
            const chs = 4 * gizmoScale;
            ctx.fillRect(cp2x - chs, cp2y - chs, chs * 2, chs * 2);
          }

          // Anchor point circle
          ctx.setLineDash([]);
          ctx.fillStyle = '#06b6d4';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5 * gizmoScale;
          const arcR = 5.5 * gizmoScale;
          ctx.beginPath();
          ctx.arc(px, py, arcR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }

      // If branching, render interactive draggable endpoint handles
      if (selected.shapeType === 'branching') {
        const endpoints = getBranchEndpoints(selected);
        endpoints.forEach((ep) => {
          const epx = ep.x * tr.scaleX;
          const epy = ep.y * tr.scaleY;
          ctx.setLineDash([]);
          ctx.fillStyle = '#a855f7';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5 * gizmoScale;
          const arcR = 6 * gizmoScale;
          ctx.beginPath();
          ctx.arc(epx, epy, arcR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }

      ctx.restore();
    }
  }
}

/**
 * Renders an individual layer with its world transform to a 2D canvas context.
 * Used for offscreen composition, rasterization, and multi-layer merging.
 */
export function renderSingleLayerToCanvas(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  allLayers: Layer[],
  time: number,
  totalDuration: number = 5,
  onImageLoad?: () => void
) {
  setSceneLayers(allLayers);
  if (!layer.visible || layer.type === 'group') return;
  if (layer.parentId && isHiddenByAncestor(layer)) return;
  if (typeof layer.startTime === 'number' && time < layer.startTime) return;
  if (typeof layer.endTime === 'number' && time > layer.endTime) return;
  const tr = getLayerWorldTransformAtTime(layer, allLayers, time);
  if (tr.opacity <= 0.001) return;

  drawEchoTrail(ctx, layer, allLayers, time, totalDuration, onImageLoad);
  drawLayerWithTransform(ctx, layer, time, totalDuration, tr, onImageLoad);
}

/**
 * Motion trail: draws fading copies of the layer as it looked a few moments earlier.
 */
function drawEchoTrail(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  allLayers: Layer[],
  time: number,
  totalDuration: number,
  onImageLoad?: () => void
) {
  if (!layer.echoEnabled) return;
  const count = Math.max(1, Math.min(12, Math.round(layer.echoCount ?? 4)));
  const delay = Math.max(0.005, layer.echoDelay ?? 0.06);
  const falloff = Math.max(0.05, Math.min(0.98, layer.echoFalloff ?? 0.6));
  const start = layer.startTime ?? 0;
  for (let i = count; i >= 1; i--) {
    const tt = time - i * delay;
    if (tt < start) continue;
    const trE = getLayerWorldTransformAtTime(layer, allLayers, tt);
    if (trE.opacity <= 0.001) continue;
    drawLayerWithTransform(ctx, layer, tt, totalDuration, trE, onImageLoad, Math.pow(falloff, i));
  }
}

/**
 * Draws a layer's content (shape / text / image) at the origin of the current context.
 */
function drawLayerBody(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  totalDuration: number,
  tr: TransformState,
  onImageLoad?: () => void
) {
  if (layer.type === 'shape') {
    renderShapeLayer(ctx, layer, time, onImageLoad, tr);
  } else if (layer.type === 'text') {
    ctx.save();
    ctx.scale(tr.scaleX, tr.scaleY);
    renderTextLayer(ctx, layer, time, totalDuration, tr);
    ctx.restore();
  } else if (layer.type === 'image') {
    renderImageLayer(ctx, layer, time, onImageLoad, tr);
  } else if (layer.type === 'video') {
    renderVideoLayer(ctx, layer, tr);
  }
}

/**
 * Applies world transform, blend mode, opacity and the FX filter stack, then draws the layer.
 */
function drawLayerWithTransform(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  totalDuration: number,
  tr: TransformState,
  onImageLoad?: () => void,
  alphaMultiplier = 1
) {
  ctx.save();
  ctx.translate(tr.x, tr.y);
  ctx.rotate((tr.rotation * Math.PI) / 180);
  ctx.globalAlpha = tr.opacity * alphaMultiplier;
  if (layer.blendMode && layer.blendMode !== 'source-over') {
    ctx.globalCompositeOperation = layer.blendMode;
  }

  const hasFilters = Boolean(
    (layer.filters && layer.filters.some((f) => f.enabled !== false && f.type !== 'none')) ||
    (layer.filterType && layer.filterType !== 'none')
  );

  if (hasFilters) {
    const dims = getLayerDimensions(ctx, layer);
    const bounds = {
      width: dims.width * Math.max(0.01, Math.abs(tr.scaleX)) + 40,
      height: dims.height * Math.max(0.01, Math.abs(tr.scaleY)) + 40,
    };
    applyLayerFilter(
      ctx,
      layer,
      time,
      (fCtx) => drawLayerBody(fCtx, layer, time, totalDuration, tr, onImageLoad),
      bounds
    );
  } else {
    drawLayerBody(ctx, layer, time, totalDuration, tr, onImageLoad);
  }

  ctx.restore();
}

/**
 * Draws a layer at the current origin using only its own animation (scale, rotation, opacity,
 * FX) — not its canvas position or parent. Used by cards that display other scene layers.
 */
function drawLayerIsolated(ctx: CanvasRenderingContext2D, layer: Layer, time: number, totalDuration: number) {
  if (layer.type === 'audio') return;
  const tr = getLayerTransformAtTime(layer, time);
  if (tr.opacity <= 0.001) return;
  if (layer.type === 'group') {
    // Groups draw their children around the group's origin (children use local coordinates)
    ctx.save();
    ctx.rotate((tr.rotation * Math.PI) / 180);
    ctx.scale(tr.scaleX, tr.scaleY);
    ctx.globalAlpha *= tr.opacity;
    drawGroupChildren(ctx, layer.id, time, totalDuration, 0);
    ctx.restore();
    return;
  }
  drawLayerWithTransform(ctx, layer, time, totalDuration, { ...tr, x: 0, y: 0 }, undefined, ctx.globalAlpha);
}

function drawGroupChildren(ctx: CanvasRenderingContext2D, groupId: string, time: number, totalDuration: number, depth: number) {
  if (depth > 6) return;
  const all = getSceneLayers();
  for (let i = all.length - 1; i >= 0; i--) {
    const child = all[i];
    if (child.parentId !== groupId || !child.visible || child.type === 'audio') continue;
    if (typeof child.startTime === 'number' && time < child.startTime) continue;
    if (typeof child.endTime === 'number' && time > child.endTime) continue;
    const tr = getLayerTransformAtTime(child, time);
    if (tr.opacity <= 0.001) continue;
    if (child.type === 'group') {
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate((tr.rotation * Math.PI) / 180);
      ctx.scale(tr.scaleX, tr.scaleY);
      ctx.globalAlpha *= tr.opacity;
      drawGroupChildren(ctx, child.id, time, totalDuration, depth + 1);
      ctx.restore();
    } else {
      drawLayerWithTransform(ctx, child, time, totalDuration, tr, undefined, ctx.globalAlpha);
    }
  }
}

/** True when any parent up the chain is hidden (hiding a group hides its contents). */
function isHiddenByAncestor(layer: Layer): boolean {
  let pid = layer.parentId;
  let guard = 0;
  while (pid && guard++ < 32) {
    const parent = getSceneLayer(pid);
    if (!parent) return false;
    if (!parent.visible) return true;
    pid = parent.parentId;
  }
  return false;
}

registerLayerDrawer(drawLayerIsolated, getLayerDimensions);
