'use client';

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  Maximize2,
  PenTool,
  Check,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  Sparkles,
  Move,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  Sliders,
  Type,
} from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import {
  getLayerWorldTransformAtTime,
  getLayerTransformAtTime,
} from '@/modules/keyframes/evaluator';
import { getLayerDimensions, renderSingleLayerToCanvas } from '@/modules/renderers/engine';
import type { Layer } from '@/types/motion';
import { getBranchEndpoints } from '@/modules/renderers/branching';
import { getAspectRatioString } from '@/components/ResolutionModal';
import { GoogleFontPicker } from '@/components/common/GoogleFontPicker';
import { preloadPopularFonts } from '@/modules/fonts/googleFonts';

type ScaleHandleType = 'tl' | 'tr' | 'br' | 'bl' | 't' | 'r' | 'b' | 'l';

/**
 * Returns scale factor to keep gizmos and interactive handles constant in physical screen size
 * across all canvas aspect ratios and resolutions (horizontal, vertical, square, 4K).
 */
function getGizmoScale(canvas: HTMLCanvasElement | null, resolution?: { width: number; height: number }): number {
  if (canvas && typeof canvas.getBoundingClientRect === 'function') {
    const rect = canvas.getBoundingClientRect();
    if (rect.height > 0) {
      return canvas.height / rect.height;
    }
  }
  const h = resolution?.height || 1080;
  return Math.max(1, h / 540);
}

export function CanvasStage() {
  const {
    canvasRef,
    layers,
    selectedLayerId,
    selectedLayer,
    selectLayer,
    updateLayer,
    currentTime,
    setAnimPropValue,
    duration,
    recordSnapshot,
    importTemplateLayer,
    canvasResolution,
    setIsResolutionModalOpen,
    editingTextLayerId,
    setEditingTextLayerId,
    isSnappingEnabled,
    toggleSnapping,
    mergeSelectedLayers,
    selectedLayerIds,
    openProject,
  } = useMotion();

  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});
  const activeSnapGuidesRef = useRef<{ x?: number; y?: number }>({});

  const isDraggingRef = useRef<boolean>(false);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const hasMovedDuringDragRef = useRef<boolean>(false);
  // Click-through selection: when clicking an already-selected layer without dragging,
  // the next layer underneath the cursor gets selected on mouse up.
  const pendingCycleRef = useRef<{ nextId: string } | null>(null);

  const draggingPointRef = useRef<{
    layerId: string;
    pointIdx: number;
    handle: 'anchor' | 'cp1' | 'cp2' | 'branchEndpoint';
  } | null>(null);

  // Interactive On-Canvas Scale & Rotate Transform Refs
  const transformDragModeRef = useRef<'move' | 'rotate' | 'scale' | null>(null);
  const scaleHandleRef = useRef<ScaleHandleType | null>(null);
  const initialTransformRef = useRef<{
    rotation: number;
    scaleX: number;
    scaleY: number;
    angle: number;
    pt: { x: number; y: number };
    dims: { width: number; height: number };
  }>({
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    pt: { x: 0, y: 0 },
    dims: { width: 100, height: 100 },
  });

  const [isDropTarget, setIsDropTarget] = useState<boolean>(false);
  const [canvasCursor, setCanvasCursor] = useState<string>('crosshair');

  // On-Canvas Inline Text Editing State
  const [editingTextValue, setEditingTextValue] = useState<string>('');
  const inlineTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Preload top Google Fonts on mount
  useEffect(() => {
    preloadPopularFonts();
  }, []);

  const commitInlineText = useCallback(() => {
    if (editingTextLayerId) {
      recordSnapshot();
      updateLayer(editingTextLayerId, { text: editingTextValue });
      setEditingTextLayerId(null);
    }
  }, [editingTextLayerId, editingTextValue, recordSnapshot, updateLayer, setEditingTextLayerId]);

  // Focus and position cursor when entering inline editing mode
  useEffect(() => {
    if (editingTextLayerId && inlineTextareaRef.current) {
      inlineTextareaRef.current.focus();
      const len = inlineTextareaRef.current.value.length;
      inlineTextareaRef.current.setSelectionRange(len, len);
    }
  }, [editingTextLayerId]);

  const getCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    },
    [canvasRef]
  );

  /**
   * Returns every selectable layer under `pt`, front-most first.
   * Uses a tiny offscreen render per candidate so only painted pixels count as hits.
   */
  const getLayersAtPoint = (
    ctx: CanvasRenderingContext2D,
    pt: { x: number; y: number },
    gizmoScale: number
  ): Layer[] => {
    const boxHits: Layer[] = [];
    const byId = new Map(layers.map((l) => [l.id, l]));
    const hiddenByParent = (l: Layer) => {
      let pid = l.parentId;
      let guard = 0;
      while (pid && guard++ < 32) {
        const p = byId.get(pid);
        if (!p) return false;
        if (!p.visible) return true;
        pid = p.parentId;
      }
      return false;
    };
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!layer.visible || layer.locked || layer.type === 'audio' || layer.type === 'group') continue;
      if (layer.parentId && hiddenByParent(layer)) continue;
      if (typeof layer.startTime === 'number' && currentTime < layer.startTime) continue;
      if (typeof layer.endTime === 'number' && currentTime > layer.endTime) continue;
      const tr = getLayerWorldTransformAtTime(layer, layers, currentTime);
      const dims = getLayerDimensions(ctx, layer);
      const hw = (dims.width * Math.abs(tr.scaleX)) / 2 + 12;
      const hh = (dims.height * Math.abs(tr.scaleY)) / 2 + 12;
      // Rotation-aware box test in the layer's local (unrotated) frame
      const hRad = (-tr.rotation * Math.PI) / 180;
      const hdx = pt.x - tr.x;
      const hdy = pt.y - tr.y;
      const lx = hdx * Math.cos(hRad) - hdy * Math.sin(hRad);
      const ly = hdx * Math.sin(hRad) + hdy * Math.cos(hRad);
      if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) boxHits.push(layer);
    }
    if (boxHits.length <= 1 || typeof document === 'undefined') return boxHits;

    const r = Math.max(3, Math.round(5 * gizmoScale)); // click tolerance radius in canvas px
    const size = r * 2 + 1;
    const probe = document.createElement('canvas');
    probe.width = size;
    probe.height = size;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) return boxHits;

    const pixelHits = boxHits.filter((layer) => {
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.clearRect(0, 0, size, size);
      pctx.translate(-pt.x + r, -pt.y + r);
      try {
        renderSingleLayerToCanvas(pctx, layer, layers, currentTime, duration);
      } catch {
        return true;
      }
      const data = pctx.getImageData(0, 0, size, size).data;
      for (let k = 3; k < data.length; k += 4) {
        if (data[k] > 24) return true;
      }
      return false;
    });
    // If nothing is painted under the cursor (e.g. a layer mid-animation), keep box hits
    return pixelHits.length > 0 ? pixelHits : boxHits;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Calculate gizmoScale to maintain constant hit test sizes regardless of resolution (vertical, 4k, square)
    const gizmoScale = getGizmoScale(canvas, canvasResolution);

    // 1. If currently selected layer has pathPoints (pathFollower, custom pathDraw, or custom cursor), check if clicked an anchor or handle
    if (
      selectedLayer &&
      (selectedLayer.isPenEditing ||
        selectedLayer.shapeType === 'custom' ||
        selectedLayer.shapeType === 'pathFollower' ||
        (selectedLayer.shapeType === 'pathDraw' && selectedLayer.pathDrawType === 'custom') ||
        (selectedLayer.shapeType === 'cursor' && selectedLayer.cursorPathMode === 'customPath')) &&
      selectedLayer.pathPoints
    ) {
      const tr = getLayerWorldTransformAtTime(selectedLayer, layers, currentTime);
      const rad = (tr.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const toWorld = (lx: number, ly: number) => {
        const sx = lx * tr.scaleX;
        const sy = ly * tr.scaleY;
        return {
          x: tr.x + (sx * cos - sy * sin),
          y: tr.y + (sx * sin + sy * cos),
        };
      };

      for (let i = 0; i < selectedLayer.pathPoints.length; i++) {
        const p = selectedLayer.pathPoints[i];
        const wp = toWorld(p.x, p.y);
        if (Math.hypot(pt.x - wp.x, pt.y - wp.y) <= 14 * gizmoScale) {
          draggingPointRef.current = { layerId: selectedLayer.id, pointIdx: i, handle: 'anchor' };
          recordSnapshot();
          return;
        }
        if (p.cp1x !== undefined && p.cp1y !== undefined) {
          const wcp1 = toWorld(p.cp1x, p.cp1y);
          if (Math.hypot(pt.x - wcp1.x, pt.y - wcp1.y) <= 12 * gizmoScale) {
            draggingPointRef.current = { layerId: selectedLayer.id, pointIdx: i, handle: 'cp1' };
            recordSnapshot();
            return;
          }
        }
        if (p.cp2x !== undefined && p.cp2y !== undefined) {
          const wcp2 = toWorld(p.cp2x, p.cp2y);
          if (Math.hypot(pt.x - wcp2.x, pt.y - wcp2.y) <= 12 * gizmoScale) {
            draggingPointRef.current = { layerId: selectedLayer.id, pointIdx: i, handle: 'cp2' };
            recordSnapshot();
            return;
          }
        }
      }

      // If Pen Tool Mode is active, clicking canvas appends a new anchor point
      if (selectedLayer.isPenEditing) {
        const invRad = (-tr.rotation * Math.PI) / 180;
        const dx = pt.x - tr.x;
        const dy = pt.y - tr.y;
        const localX = Math.round(
          (dx * Math.cos(invRad) - dy * Math.sin(invRad)) / Math.max(0.001, tr.scaleX)
        );
        const localY = Math.round(
          (dx * Math.sin(invRad) + dy * Math.cos(invRad)) / Math.max(0.001, tr.scaleY)
        );

        const currentPts = selectedLayer.pathPoints || [];
        const last = currentPts[currentPts.length - 1];
        const newPt = {
          x: localX,
          y: localY,
          cp1x: last ? Math.round(last.x + (localX - last.x) * 0.4) : undefined,
          cp1y: last ? Math.round(last.y + (localY - last.y) * 0.4) : undefined,
          cp2x: last ? Math.round(last.x + (localX - last.x) * 0.7) : undefined,
          cp2y: last ? Math.round(last.y + (localY - last.y) * 0.7) : undefined,
        };
        recordSnapshot();
        updateLayer(selectedLayer.id, {
          pathDrawType: selectedLayer.shapeType === 'pathDraw' ? 'custom' : selectedLayer.pathDrawType,
          pathPoints: [...currentPts, newPt],
        });
        return;
      }
    }

    // 2. If currently selected layer is branching, check if clicked an endpoint handle
    if (selectedLayer && selectedLayer.shapeType === 'branching') {
      const tr = getLayerWorldTransformAtTime(selectedLayer, layers, currentTime);
      const rad = (tr.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const toWorld = (lx: number, ly: number) => {
        const sx = lx * tr.scaleX;
        const sy = ly * tr.scaleY;
        return {
          x: tr.x + (sx * cos - sy * sin),
          y: tr.y + (sx * sin + sy * cos),
        };
      };

      const endpoints = getBranchEndpoints(selectedLayer);
      for (let i = 0; i < endpoints.length; i++) {
        const ep = endpoints[i];
        const wp = toWorld(ep.x, ep.y);
        if (Math.hypot(pt.x - wp.x, pt.y - wp.y) <= 16 * gizmoScale) {
          draggingPointRef.current = {
            layerId: selectedLayer.id,
            pointIdx: i,
            handle: 'branchEndpoint',
          };
          recordSnapshot();
          return;
        }
      }
    }

    // 3. Interactive Transform Gizmo: Check if clicked Rotation Handle or 8 Scale Handles on Selected Layer
    if (selectedLayer && !selectedLayer.isPenEditing && !selectedLayer.locked) {
      const tr = getLayerWorldTransformAtTime(selectedLayer, layers, currentTime);
      const dims = getLayerDimensions(ctx, selectedLayer);
      const pad = 8 * gizmoScale;
      const hw = (dims.width * Math.abs(tr.scaleX)) / 2 + pad;
      const hh = (dims.height * Math.abs(tr.scaleY)) / 2 + pad;

      const dx = pt.x - tr.x;
      const dy = pt.y - tr.y;
      const rad = (-tr.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const unrotX = dx * cos - dy * sin;
      const unrotY = dx * sin + dy * cos;

      // A) Check Rotation Handle Knob at (0, -hh - rotStemLength)
      const rotStemLength = 28 * gizmoScale;
      const rotY = -hh - rotStemLength;
      if (Math.hypot(unrotX, unrotY - rotY) <= 18 * gizmoScale) {
        transformDragModeRef.current = 'rotate';
        initialTransformRef.current = {
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
          angle: Math.atan2(pt.y - tr.y, pt.x - tr.x) * (180 / Math.PI),
          pt,
          dims,
        };
        recordSnapshot();
        return;
      }

      // B) Check 8 Scale Handles (4 Corners + 4 Edge Midpoints)
      const scaleHandles: Array<{ key: ScaleHandleType; x: number; y: number }> = [
        { key: 'tl', x: -hw, y: -hh },
        { key: 'tr', x: hw, y: -hh },
        { key: 'br', x: hw, y: hh },
        { key: 'bl', x: -hw, y: hh },
        { key: 't', x: 0, y: -hh },
        { key: 'r', x: hw, y: 0 },
        { key: 'b', x: 0, y: hh },
        { key: 'l', x: -hw, y: 0 },
      ];

      for (const sh of scaleHandles) {
        if (Math.hypot(unrotX - sh.x, unrotY - sh.y) <= 14 * gizmoScale) {
          transformDragModeRef.current = 'scale';
          scaleHandleRef.current = sh.key;
          initialTransformRef.current = {
            rotation: tr.rotation,
            scaleX: tr.scaleX,
            scaleY: tr.scaleY,
            angle: 0,
            pt,
            dims,
          };
          recordSnapshot();
          return;
        }
      }
    }

    // 4. Hit test layers from foreground to background using world transform
    // Pixel-accurate hit list (front → back). Transparent areas of a layer let clicks fall
    // through to layers behind it; falls back to bounding boxes if nothing is painted there.
    const hits = getLayersAtPoint(ctx, pt, gizmoScale);
    if (hits.length > 0) {
      let target: Layer = hits[0];
      const selIdx = selectedLayer ? hits.findIndex((l) => l.id === selectedLayer.id) : -1;
      pendingCycleRef.current = null;

      if (e.altKey && hits.length > 1) {
        // Alt+click: select the layer directly beneath the current one at this point
        target = hits[(selIdx + 1) % hits.length];
      } else if (selIdx !== -1) {
        // Keep the selected layer so it can be dragged even when it's behind others.
        // A plain click (no drag) cycles to the next layer underneath on mouse up.
        target = hits[selIdx];
        if (hits.length > 1 && !(e.shiftKey || e.ctrlKey || e.metaKey)) {
          pendingCycleRef.current = { nextId: hits[(selIdx + 1) % hits.length].id };
        }
      }

      if (editingTextLayerId && editingTextLayerId !== target.id) {
        commitInlineText();
      }
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        // Additive multi-select without starting a drag
        selectLayer(target.id, true);
        return;
      }
      const tr = getLayerWorldTransformAtTime(target, layers, currentTime);
      if (!selectedLayer || selectedLayer.id !== target.id) selectLayer(target.id);
      transformDragModeRef.current = 'move';
      isDraggingRef.current = true;
      dragOffsetRef.current = { x: pt.x - tr.x, y: pt.y - tr.y };
      dragStartPosRef.current = { x: pt.x, y: pt.y };
      hasMovedDuringDragRef.current = false;
      recordSnapshot();
      return;
    }
    pendingCycleRef.current = null;

    // Clicked empty canvas space
    if (editingTextLayerId) {
      commitInlineText();
    }
    selectLayer(null);
  };

  // Canvas Double Click Handler (instantly enters text edit if double clicked on text)
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!layer.visible) continue;
      if (typeof layer.startTime === 'number' && currentTime < layer.startTime) continue;
      if (typeof layer.endTime === 'number' && currentTime > layer.endTime) continue;

      if (layer.type === 'audio') continue;
      const tr = getLayerWorldTransformAtTime(layer, layers, currentTime);
      const dims = getLayerDimensions(ctx, layer);
      const hw = (dims.width * Math.abs(tr.scaleX)) / 2 + 12;
      const hh = (dims.height * Math.abs(tr.scaleY)) / 2 + 12;
      // Rotation-aware hit test: bring the click into the layer's local (unrotated) frame
      const hRad = (-tr.rotation * Math.PI) / 180;
      const hdx = pt.x - tr.x;
      const hdy = pt.y - tr.y;
      const lx = hdx * Math.cos(hRad) - hdy * Math.sin(hRad);
      const ly = hdx * Math.sin(hRad) + hdy * Math.cos(hRad);

      if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
        selectLayer(layer.id);
        if (layer.type === 'text') {
          setEditingTextLayerId(layer.id);
          setEditingTextValue(layer.text || '');
          setTimeout(() => {
            if (inlineTextareaRef.current) {
              inlineTextareaRef.current.focus();
              inlineTextareaRef.current.select();
            }
          }, 10);
        }
        return;
      }
    }
  };

  // Canvas Hover Cursor Update
  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (transformDragModeRef.current || isDraggingRef.current) return;
    const pt = getCanvasCoords(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (selectedLayer && !selectedLayer.isPenEditing) {
      const tr = getLayerWorldTransformAtTime(selectedLayer, layers, currentTime);
      const dims = getLayerDimensions(ctx, selectedLayer);
      const gizmoScale = getGizmoScale(canvas, canvasResolution);
      const pad = 8 * gizmoScale;
      const hw = (dims.width * Math.abs(tr.scaleX)) / 2 + pad;
      const hh = (dims.height * Math.abs(tr.scaleY)) / 2 + pad;

      const dx = pt.x - tr.x;
      const dy = pt.y - tr.y;
      const rad = (-tr.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const unrotX = dx * cos - dy * sin;
      const unrotY = dx * sin + dy * cos;

      // Rotation Handle Knob
      const rotStemLength = 28 * gizmoScale;
      const rotY = -hh - rotStemLength;
      if (Math.hypot(unrotX, unrotY - rotY) <= 18 * gizmoScale) {
        setCanvasCursor('grab');
        return;
      }

      // 8 Scale Handles
      const scaleHandles: Array<{ key: ScaleHandleType; x: number; y: number; cursor: string }> = [
        { key: 'tl', x: -hw, y: -hh, cursor: 'nwse-resize' },
        { key: 'tr', x: hw, y: -hh, cursor: 'nesw-resize' },
        { key: 'br', x: hw, y: hh, cursor: 'nwse-resize' },
        { key: 'bl', x: -hw, y: hh, cursor: 'nesw-resize' },
        { key: 't', x: 0, y: -hh, cursor: 'ns-resize' },
        { key: 'r', x: hw, y: 0, cursor: 'ew-resize' },
        { key: 'b', x: 0, y: hh, cursor: 'ns-resize' },
        { key: 'l', x: -hw, y: 0, cursor: 'ew-resize' },
      ];

      for (const sh of scaleHandles) {
        if (Math.hypot(unrotX - sh.x, unrotY - sh.y) <= 14 * gizmoScale) {
          setCanvasCursor(sh.cursor);
          return;
        }
      }

      // Inside selected layer
      if (
        Math.abs(unrotX) <= hw &&
        Math.abs(unrotY) <= hh
      ) {
        setCanvasCursor('move');
        return;
      }
    }

    setCanvasCursor('crosshair');
  };

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      const pt = getCanvasCoords(e.clientX, e.clientY);

      // Handle Interactive Rotation Dragging
      if (transformDragModeRef.current === 'rotate' && selectedLayerId) {
        const targetLayer = layers.find((l) => l.id === selectedLayerId);
        if (!targetLayer) return;
        const tr = getLayerWorldTransformAtTime(targetLayer, layers, currentTime);
        const curAngle = Math.atan2(pt.y - tr.y, pt.x - tr.x) * (180 / Math.PI);
        const diff = curAngle - initialTransformRef.current.angle;
        let newRot = initialTransformRef.current.rotation + diff;
        if (e.shiftKey) {
          newRot = Math.round(newRot / 15) * 15;
        }
        setAnimPropValue(selectedLayerId, 'rotation', Math.round(newRot), true);
        return;
      }

      // Handle Interactive Scale Dragging
      if (transformDragModeRef.current === 'scale' && selectedLayerId) {
        const targetLayer = layers.find((l) => l.id === selectedLayerId);
        if (!targetLayer) return;
        const tr = getLayerWorldTransformAtTime(targetLayer, layers, currentTime);
        const dx = pt.x - tr.x;
        const dy = pt.y - tr.y;
        const rad = (-tr.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const unrotX = dx * cos - dy * sin;
        const unrotY = dx * sin + dy * cos;

        const gizmoScale = getGizmoScale(canvasRef.current, canvasResolution);
        const pad = 8 * gizmoScale;
        const baseW = Math.max(10, initialTransformRef.current.dims.width);
        const baseH = Math.max(10, initialTransformRef.current.dims.height);
        const handle = scaleHandleRef.current;

        let sx = Math.abs(initialTransformRef.current.scaleX);
        let sy = Math.abs(initialTransformRef.current.scaleY);

        if (handle === 'r' || handle === 'l') {
          sx = Math.max(0.05, Math.max(0, Math.abs(unrotX) - pad) / (baseW / 2));
        } else if (handle === 't' || handle === 'b') {
          sy = Math.max(0.05, Math.max(0, Math.abs(unrotY) - pad) / (baseH / 2));
        } else {
          // Corners: uniform proportional scale
          const calcX = Math.max(0, Math.abs(unrotX) - pad) / (baseW / 2);
          const calcY = Math.max(0, Math.abs(unrotY) - pad) / (baseH / 2);
          const uniform = Math.max(0.05, (calcX + calcY) / 2);
          sx = uniform;
          sy = uniform;
        }

        if (initialTransformRef.current.scaleX < 0) sx = -sx;
        if (initialTransformRef.current.scaleY < 0) sy = -sy;

        setAnimPropValue(selectedLayerId, 'scaleX', Math.round(sx * 100) / 100, true);
        setAnimPropValue(selectedLayerId, 'scaleY', Math.round(sy * 100) / 100, true);
        return;
      }

      // Handle dragging an endpoint on a branching layer
      if (draggingPointRef.current?.handle === 'branchEndpoint') {
        const targetLayer = layers.find((l) => l.id === draggingPointRef.current?.layerId);
        if (!targetLayer) return;

        const tr = getLayerWorldTransformAtTime(targetLayer, layers, currentTime);
        const invRad = (-tr.rotation * Math.PI) / 180;
        const dx = pt.x - tr.x;
        const dy = pt.y - tr.y;
        const localX = Math.round(
          (dx * Math.cos(invRad) - dy * Math.sin(invRad)) / Math.max(0.001, tr.scaleX)
        );
        const localY = Math.round(
          (dx * Math.sin(invRad) + dy * Math.cos(invRad)) / Math.max(0.001, tr.scaleY)
        );

        const currentEndpoints = getBranchEndpoints(targetLayer);
        const updated = [...currentEndpoints];
        updated[draggingPointRef.current.pointIdx] = { x: localX, y: localY };

        updateLayer(targetLayer.id, { branchEndpoints: updated }, true);
        return;
      }

      // Handle dragging an anchor point or control handle on a pathFollower
      if (draggingPointRef.current) {
        const targetLayer = layers.find((l) => l.id === draggingPointRef.current?.layerId);
        if (!targetLayer || !targetLayer.pathPoints) return;

        const tr = getLayerWorldTransformAtTime(targetLayer, layers, currentTime);
        const invRad = (-tr.rotation * Math.PI) / 180;
        const dx = pt.x - tr.x;
        const dy = pt.y - tr.y;
        const localX = Math.round(
          (dx * Math.cos(invRad) - dy * Math.sin(invRad)) / Math.max(0.001, tr.scaleX)
        );
        const localY = Math.round(
          (dx * Math.sin(invRad) + dy * Math.cos(invRad)) / Math.max(0.001, tr.scaleY)
        );

        const { pointIdx, handle } = draggingPointRef.current;
        const updated = targetLayer.pathPoints.map((p, idx) => {
          if (idx !== pointIdx) return p;
          if (handle === 'cp1') {
            return { ...p, cp1x: localX, cp1y: localY };
          }
          if (handle === 'cp2') {
            return { ...p, cp2x: localX, cp2y: localY };
          }
          const shiftX = localX - p.x;
          const shiftY = localY - p.y;
          return {
            ...p,
            x: localX,
            y: localY,
            cp1x: p.cp1x !== undefined ? p.cp1x + shiftX : undefined,
            cp1y: p.cp1y !== undefined ? p.cp1y + shiftY : undefined,
            cp2x: p.cp2x !== undefined ? p.cp2x + shiftX : undefined,
            cp2y: p.cp2y !== undefined ? p.cp2y + shiftY : undefined,
          };
        });

        updateLayer(targetLayer.id, { pathPoints: updated }, true);
        return;
      }

      // Handle Layer Position Dragging
      if (
        (transformDragModeRef.current === 'move' || isDraggingRef.current) &&
        selectedLayerId
      ) {
        if (dragStartPosRef.current) {
          const dist = Math.hypot(pt.x - dragStartPosRef.current.x, pt.y - dragStartPosRef.current.y);
          if (dist > 3) {
            hasMovedDuringDragRef.current = true;
            pendingCycleRef.current = null;
          }
        }
        // Ignore sub-threshold jitter so a simple click never nudges the layer
        if (!hasMovedDuringDragRef.current) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const targetLayer = layers.find((l) => l.id === selectedLayerId);
        if (!targetLayer) return;

        const targetWorldX = pt.x - dragOffsetRef.current.x;
        const targetWorldY = pt.y - dragOffsetRef.current.y;

        let finalWorldX = targetWorldX;
        let finalWorldY = targetWorldY;
        let snapGuideX: number | undefined = undefined;
        let snapGuideY: number | undefined = undefined;

        if (isSnappingEnabled) {
          const snapThreshold = 8;
          const canvasMidX = canvasResolution.width / 2;
          const canvasMidY = canvasResolution.height / 2;

          // Candidate X snap points: canvas center, 0, canvasWidth
          const snapPointsX: number[] = [canvasMidX, 0, canvasResolution.width];
          const snapPointsY: number[] = [canvasMidY, 0, canvasResolution.height];

          // Add other visible layers' world centers
          layers.forEach((other) => {
            if (other.id === selectedLayerId || !other.visible) return;
            if (typeof other.startTime === 'number' && currentTime < other.startTime) return;
            if (typeof other.endTime === 'number' && currentTime > other.endTime) return;
            const otherTr = getLayerWorldTransformAtTime(other, layers, currentTime);
            snapPointsX.push(otherTr.x);
            snapPointsY.push(otherTr.y);
          });

          // Check X snap
          let bestDiffX = snapThreshold;
          for (const sx of snapPointsX) {
            const diff = Math.abs(finalWorldX - sx);
            if (diff < bestDiffX) {
              bestDiffX = diff;
              finalWorldX = sx;
              snapGuideX = sx;
            }
          }

          // Check Y snap
          let bestDiffY = snapThreshold;
          for (const sy of snapPointsY) {
            const diff = Math.abs(finalWorldY - sy);
            if (diff < bestDiffY) {
              bestDiffY = diff;
              finalWorldY = sy;
              snapGuideY = sy;
            }
          }
        }

        activeSnapGuidesRef.current = { x: snapGuideX, y: snapGuideY };
        setSnapGuides({ x: snapGuideX, y: snapGuideY });

        let localX = Math.round(finalWorldX);
        let localY = Math.round(finalWorldY);

        // If parented, convert world position into local coordinates relative to parent
        if (targetLayer.parentId) {
          const parent = layers.find((l) => l.id === targetLayer.parentId);
          if (parent) {
            const parentWorldTr = getLayerWorldTransformAtTime(parent, layers, currentTime);
            const dx = finalWorldX - parentWorldTr.x;
            const dy = finalWorldY - parentWorldTr.y;
            const rad = (-parentWorldTr.rotation * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);

            localX = Math.round((dx * cos - dy * sin) / Math.max(0.001, parentWorldTr.scaleX));
            localY = Math.round((dx * sin + dy * cos) / Math.max(0.001, parentWorldTr.scaleY));
          }
        }

        setAnimPropValue(selectedLayerId, 'x', localX, true);
        setAnimPropValue(selectedLayerId, 'y', localY, true);
      }
    };

    const handleGlobalMouseUp = () => {
      if (pendingCycleRef.current && !hasMovedDuringDragRef.current) {
        selectLayer(pendingCycleRef.current.nextId);
      }
      pendingCycleRef.current = null;
      activeSnapGuidesRef.current = {};
      setSnapGuides({});
      dragStartPosRef.current = null;
      hasMovedDuringDragRef.current = false;
      draggingPointRef.current = null;
      isDraggingRef.current = false;
      transformDragModeRef.current = null;
      scaleHandleRef.current = null;
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        mergeSelectedLayers();
        return;
      }
      if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        toggleSnapping();
        return;
      }
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    window.addEventListener('keydown', handleGlobalKeyDown);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [
    selectedLayerId,
    setAnimPropValue,
    canvasRef,
    layers,
    currentTime,
    getCanvasCoords,
    updateLayer,
    isSnappingEnabled,
    toggleSnapping,
    mergeSelectedLayers,
    canvasResolution,
    selectLayer,
  ]);

  // Handle Drag & Drop from Template Library onto Canvas
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDropTarget(true);
  };

  const handleDragLeave = () => {
    setIsDropTarget(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDropTarget(false);

    // 1. Check if user dropped a .json file directly from desktop/explorer
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json') {
        openProject(file);
        return;
      }
    }

    // 2. Check for internal template layer drag & drop
    const templateData =
      e.dataTransfer.getData('motionfx-template-layer') ||
      e.dataTransfer.getData('application/json');

    if (templateData) {
      try {
        const parsed = JSON.parse(templateData);
        if (parsed) {
          const pt = getCanvasCoords(e.clientX, e.clientY);
          importTemplateLayer(parsed, currentTime, {
            x: Math.round(pt.x),
            y: Math.round(pt.y),
          });
        }
      } catch (err) {
        console.error('Failed to parse dropped template layer onto canvas:', err);
      }
    }
  };

  // Derive active layer transform values for HUD
  const curTransform = selectedLayer ? getLayerTransformAtTime(selectedLayer, currentTime) : null;
  const selectedLayerWorldTr = selectedLayer
    ? getLayerWorldTransformAtTime(selectedLayer, layers, currentTime)
    : null;
  const currentScalePct = curTransform
    ? Math.round(((Math.abs(curTransform.scaleX) + Math.abs(curTransform.scaleY)) / 2) * 100)
    : 100;
  const currentRotationDeg = curTransform ? Math.round(curTransform.rotation) : 0;

  return (
    <main
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex-1 bg-[#0d0d0f] flex flex-col items-center justify-center relative overflow-hidden p-4 select-none ${
        isDropTarget ? 'ring-4 ring-purple-500/30' : ''
      }`}
    >
      {/* Floating Status & Helper Bar */}
      <div className="absolute top-3 left-4 right-4 flex items-center justify-between pointer-events-none z-10">
        <div className="bg-[#161619]/90 backdrop-blur border border-[#242428] px-3 py-1.5 rounded text-xs text-zinc-300 flex items-center gap-2 pointer-events-auto shadow-xl">
          <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse"></span>
          <span>
            {isDropTarget
              ? 'Release to drop template element here onto canvas'
              : selectedLayer?.type === 'text'
              ? 'Click or Double-Click text to edit directly • Drag handles to scale/rotate'
              : selectedLayerId
              ? 'Drag gizmo handles to Scale • Top knob to Rotate • Body to Reposition'
              : 'Click any element to select, transform, or keyframe • Drag template layers here'}
          </span>
        </div>

        <button
          onClick={() => setIsResolutionModalOpen(true)}
          className="bg-[#161619]/90 backdrop-blur border border-[#242428] hover:border-purple-500/40 px-2.5 py-1 rounded text-xs font-mono text-zinc-300 hover:text-purple-300 pointer-events-auto shadow-xl transition flex items-center gap-1.5 cursor-pointer"
          title="Click to change canvas resolution & framerate"
        >
          <Maximize2 className="w-3 h-3 text-purple-400" />
          <span>
            {canvasResolution.width} × {canvasResolution.height}
          </span>
          <span className="text-[10px] text-zinc-500">
            ({getAspectRatioString(canvasResolution.width, canvasResolution.height)})
          </span>
        </button>
      </div>

      {/* Pen Tool Active Banner */}
      {selectedLayer?.isPenEditing && (
        <div className="absolute top-13 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-950/90 border border-purple-500/80 text-white text-xs shadow-2xl backdrop-blur">
          <PenTool className="w-3.5 h-3.5 text-purple-300" />
          <span>Click canvas to add path points • Drag cyan or pink dots to curve</span>
          <button
            type="button"
            onClick={() => updateLayer(selectedLayer.id, { isPenEditing: false })}
            className="ml-2 px-2.5 py-0.5 rounded-full bg-purple-600 hover:bg-purple-500 text-[10px] font-bold text-white transition cursor-pointer flex items-center gap-1"
          >
            <Check className="w-3 h-3" />
            <span>Done</span>
          </button>
        </div>
      )}

      {/* Stage Canvas Frame */}
      <div
        className="relative shadow-2xl shadow-black rounded-lg overflow-hidden border border-[#242428] canvas-checkerboard flex items-center justify-center max-w-full max-h-[calc(100%-80px)]"
        style={{
          aspectRatio: `${canvasResolution.width} / ${canvasResolution.height}`,
        }}
      >
        <canvas
          ref={canvasRef}
          width={canvasResolution.width}
          height={canvasResolution.height}
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          onMouseMove={handleCanvasMouseMove}
          className="block max-w-full max-h-full w-auto h-auto"
          style={{
            aspectRatio: `${canvasResolution.width} / ${canvasResolution.height}`,
            cursor: canvasCursor,
          }}
        />

        {/* Active Smart Snapping Guide Lines */}
        {snapGuides.x !== undefined && (
          <div
            className="absolute top-0 bottom-0 pointer-events-none z-20 border-l border-dashed border-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.9)]"
            style={{ left: `${(snapGuides.x / canvasResolution.width) * 100}%` }}
          />
        )}
        {snapGuides.y !== undefined && (
          <div
            className="absolute left-0 right-0 pointer-events-none z-20 border-t border-dashed border-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.9)]"
            style={{ top: `${(snapGuides.y / canvasResolution.height) * 100}%` }}
          />
        )}

        {/* On-Canvas Direct Inline Text Editor with Blinking Cursor */}
        {editingTextLayerId && selectedLayer && selectedLayer.id === editingTextLayerId && selectedLayerWorldTr && (() => {
          const canvas = canvasRef.current;
          const rect = canvas?.getBoundingClientRect();
          const screenScale = rect && canvasResolution.width > 0 ? rect.width / canvasResolution.width : 1;
          const screenFontSize = Math.max(10, Math.round((selectedLayer.fontSize || 48) * Math.abs(selectedLayerWorldTr.scaleY) * screenScale));
          const ctx = canvas?.getContext('2d');
          let textW = 120;
          if (ctx) {
            const family = selectedLayer.fontFamily ? `"${selectedLayer.fontFamily}", ` : '';
            const weight = selectedLayer.fontWeight || 'bold';
            const style = selectedLayer.fontStyle === 'italic' ? 'italic ' : '';
            ctx.font = `${style}${weight} ${selectedLayer.fontSize || 48}px ${family}"Geist", "Inter", -apple-system, sans-serif`;
            textW = Math.max(
              ...(editingTextValue || ' ').split('\n').map((ln) => ctx.measureText(ln || ' ').width)
            );
          }
          const screenWidth = Math.max(60, Math.round(textW * Math.abs(selectedLayerWorldTr.scaleX) * screenScale + 36));

          return (
            <div
              className="absolute z-30 pointer-events-auto"
              style={{
                left: `${(selectedLayerWorldTr.x / canvasResolution.width) * 100}%`,
                top: `${(selectedLayerWorldTr.y / canvasResolution.height) * 100}%`,
                transform: `translate(-50%, -50%) rotate(${selectedLayerWorldTr.rotation}deg)`,
                width: `${screenWidth}px`,
              }}
            >
              <textarea
                ref={inlineTextareaRef}
                rows={Math.max(1, editingTextValue.split('\n').length)}
                value={editingTextValue}
                onChange={(e) => {
                  setEditingTextValue(e.target.value);
                  updateLayer(selectedLayer.id, { text: e.target.value }, true);
                }}
                onBlur={commitInlineText}
                onKeyDown={(e) => {
                  // Enter commits, Shift+Enter inserts a new line
                  if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
                    e.preventDefault();
                    commitInlineText();
                  }
                }}
                autoFocus
                className="w-full bg-transparent border-none outline-none ring-0 p-0 m-0 cursor-text select-text resize-none overflow-hidden"
                style={{
                  fontFamily: selectedLayer.fontFamily
                    ? `"${selectedLayer.fontFamily}", "Geist", "Inter", -apple-system, sans-serif`
                    : '"Geist", "Inter", -apple-system, sans-serif',
                  fontSize: `${screenFontSize}px`,
                  fontWeight: selectedLayer.fontWeight || 'bold',
                  fontStyle: selectedLayer.fontStyle || 'normal',
                  color: selectedLayer.fill || '#ffffff',
                  caretColor: selectedLayer.fill || '#a855f7',
                  lineHeight: String(selectedLayer.lineHeight ?? 1.25),
                  letterSpacing: `${(selectedLayer.letterSpacing ?? 0) * screenScale}px`,
                  textAlign: selectedLayer.textAlign || 'center',
                  textTransform: selectedLayer.textUppercase ? 'uppercase' : 'none',
                }}
              />
            </div>
          );
        })()}
      </div>

      {/* Interactive Transform HUD: Scale & Rotate Controls for Selected Layer */}
      {selectedLayer && curTransform && (
        <div className="mt-3.5 bg-[#161619]/95 backdrop-blur-md border border-[#2c2c34] shadow-2xl rounded-2xl px-4 py-2 flex flex-wrap items-center justify-center gap-4 text-xs z-20 animate-in fade-in slide-in-from-bottom-2 duration-150">
          {/* Active Layer Tag */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#2c2c34]">
            <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
            <span className="font-semibold text-white max-w-[120px] truncate">
              {selectedLayer.name}
            </span>
          </div>

          {/* Direct Text Editor in HUD */}
          {selectedLayer.type === 'text' && (
            <>
              <div className="flex items-center gap-2 pr-2 border-r border-[#2c2c34]">
                <span className="text-[11px] font-semibold uppercase text-zinc-400 flex items-center gap-1">
                  <Type className="w-3 h-3 text-purple-400" />
                  Text
                </span>
                <input
                  type="text"
                  // Show line breaks as " ⏎ " so multi-line text survives edits in this single-line field
                  value={(selectedLayer.text || '').replace(/\n/g, ' ⏎ ')}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, { text: e.target.value.replace(/ ?⏎ ?/g, '\n') })
                  }
                  title="Use the inspector or double-click the canvas text for multi-line editing"
                  placeholder="Text content..."
                  className="bg-[#101012] border border-[#2d2d38] focus:border-purple-500 rounded px-2 py-1 text-xs text-white outline-none w-28 sm:w-40 font-medium"
                />
                <div className="w-32">
                  <GoogleFontPicker
                    value={selectedLayer.fontFamily || 'Inter'}
                    onChange={(fontFamily) => updateLayer(selectedLayer.id, { fontFamily })}
                    compact={true}
                  />
                </div>
              </div>
            </>
          )}

          {/* Scale Section */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase text-zinc-400 flex items-center gap-1">
              <ZoomIn className="w-3 h-3 text-purple-400" />
              Scale
            </span>

            <button
              type="button"
              onClick={() => {
                const newSx = Math.max(0.1, curTransform.scaleX - 0.1);
                const newSy = Math.max(0.1, curTransform.scaleY - 0.1);
                setAnimPropValue(selectedLayer.id, 'scaleX', Math.round(newSx * 100) / 100);
                setAnimPropValue(selectedLayer.id, 'scaleY', Math.round(newSy * 100) / 100);
              }}
              className="w-6 h-6 rounded bg-[#202026] hover:bg-[#2b2b34] text-zinc-300 font-bold flex items-center justify-center transition cursor-pointer"
              title="Scale Down (-10%)"
            >
              -
            </button>

            <span className="font-mono text-purple-300 font-bold min-w-[42px] text-center">
              {currentScalePct}%
            </span>

            <button
              type="button"
              onClick={() => {
                const newSx = curTransform.scaleX + 0.1;
                const newSy = curTransform.scaleY + 0.1;
                setAnimPropValue(selectedLayer.id, 'scaleX', Math.round(newSx * 100) / 100);
                setAnimPropValue(selectedLayer.id, 'scaleY', Math.round(newSy * 100) / 100);
              }}
              className="w-6 h-6 rounded bg-[#202026] hover:bg-[#2b2b34] text-zinc-300 font-bold flex items-center justify-center transition cursor-pointer"
              title="Scale Up (+10%)"
            >
              +
            </button>

            {/* Quick Scale Presets */}
            <div className="hidden sm:flex items-center gap-1 ml-1">
              {[50, 100, 150, 200].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    const factor = pct / 100;
                    setAnimPropValue(selectedLayer.id, 'scaleX', factor);
                    setAnimPropValue(selectedLayer.id, 'scaleY', factor);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                    currentScalePct === pct
                      ? 'bg-purple-600 text-white font-bold'
                      : 'bg-[#202026] text-zinc-400 hover:text-white'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="h-5 w-[1px] bg-[#2c2c34] hidden sm:block"></div>

          {/* Rotate Section */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase text-zinc-400 flex items-center gap-1">
              <RotateCw className="w-3 h-3 text-purple-400" />
              Rotate
            </span>

            <button
              type="button"
              onClick={() => {
                const newRot = Math.round(curTransform.rotation - 90);
                setAnimPropValue(selectedLayer.id, 'rotation', newRot);
              }}
              className="p-1 rounded bg-[#202026] hover:bg-[#2b2b34] text-zinc-300 transition cursor-pointer"
              title="Rotate Left (-90°)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <span className="font-mono text-purple-300 font-bold min-w-[36px] text-center">
              {currentRotationDeg}°
            </span>

            <button
              type="button"
              onClick={() => {
                const newRot = Math.round(curTransform.rotation + 90);
                setAnimPropValue(selectedLayer.id, 'rotation', newRot);
              }}
              className="p-1 rounded bg-[#202026] hover:bg-[#2b2b34] text-zinc-300 transition cursor-pointer"
              title="Rotate Right (+90°)"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {/* Quick Angle Presets */}
            <div className="hidden sm:flex items-center gap-1 ml-1">
              {[0, 45, 90, 180].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => {
                    setAnimPropValue(selectedLayer.id, 'rotation', deg);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                    currentRotationDeg === deg
                      ? 'bg-purple-600 text-white font-bold'
                      : 'bg-[#202026] text-zinc-400 hover:text-white'
                  }`}
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          <div className="h-5 w-[1px] bg-[#2c2c34] hidden md:block"></div>

          {/* Quick Flip & Reset Section */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAnimPropValue(selectedLayer.id, 'scaleX', -curTransform.scaleX);
              }}
              className="p-1.5 rounded bg-[#202026] hover:bg-[#2b2b34] text-zinc-300 transition cursor-pointer"
              title="Flip Horizontally"
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setAnimPropValue(selectedLayer.id, 'scaleY', -curTransform.scaleY);
              }}
              className="p-1.5 rounded bg-[#202026] hover:bg-[#2b2b34] text-zinc-300 transition cursor-pointer"
              title="Flip Vertically"
            >
              <FlipVertical className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setAnimPropValue(selectedLayer.id, 'scaleX', 1);
                setAnimPropValue(selectedLayer.id, 'scaleY', 1);
                setAnimPropValue(selectedLayer.id, 'rotation', 0);
              }}
              className="px-2 py-1 rounded bg-[#202026] hover:bg-[#2b2b34] text-[10px] font-semibold text-zinc-400 hover:text-white transition cursor-pointer flex items-center gap-1"
              title="Reset Transform (100% Scale & 0° Rotation)"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
