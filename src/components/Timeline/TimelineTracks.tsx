'use client';

import React, { useRef, useState, useEffect, useCallback, useMemo, useLayoutEffect } from 'react';
import { Sparkles, Maximize2, ChevronDown, ChevronRight, Diamond, Wand2, Volume2 } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { AnimatableProp, Keyframe, Layer, SelectedKeyframeRef } from '@/types/motion';
import { getInterpolatedValue, hasKeyframeAtTime } from '@/modules/keyframes/evaluator';
import { getWaveformPreview } from '@/modules/audio/audioEngine';

const PROP_META: Record<
  AnimatableProp,
  { label: string; unit: string; color: string; format: (v: number) => string }
> = {
  x: { label: 'Position X', unit: 'px', color: '#f87171', format: (v) => `${Math.round(v)}px` },
  y: { label: 'Position Y', unit: 'px', color: '#4ade80', format: (v) => `${Math.round(v)}px` },
  scaleX: { label: 'Scale X', unit: '%', color: '#60a5fa', format: (v) => `${(v * 100).toFixed(0)}%` },
  scaleY: { label: 'Scale Y', unit: '%', color: '#93c5fd', format: (v) => `${(v * 100).toFixed(0)}%` },
  rotation: { label: 'Rotation', unit: '°', color: '#facc15', format: (v) => `${Math.round(v)}°` },
  opacity: { label: 'Opacity', unit: '%', color: '#c084fc', format: (v) => `${Math.round(v * 100)}%` },
  barPercentage: { label: 'Bar Fill', unit: '%', color: '#fbbf24', format: (v) => `${Math.round(v)}%` },
  branchGrowth: { label: 'Branch Lifetime', unit: '%', color: '#34d399', format: (v) => `${Math.round(v)}%` },
  followerProgress: { label: 'Path Follower', unit: '%', color: '#22d3ee', format: (v) => `${Math.round(v)}%` },
  arrayProgress: { label: 'Array Spawn', unit: '%', color: '#f472b6', format: (v) => `${Math.round(v)}%` },
  cardProgress: { label: 'Card Stack', unit: '%', color: '#a78bfa', format: (v) => `${Math.round(v)}%` },
  cardFocus: { label: 'Card Focus', unit: '#', color: '#818cf8', format: (v) => `#${v.toFixed(2).replace(/\.?0+$/, '')}` },
  pathDrawProgress: { label: 'Path Draw', unit: '%', color: '#fb7185', format: (v) => `${Math.round(v)}%` },
  buttonProgress: { label: 'Button Motion', unit: '%', color: '#2dd4bf', format: (v) => `${Math.round(v)}%` },
  cursorProgress: { label: 'Cursor Flight', unit: '%', color: '#38bdf8', format: (v) => `${Math.round(v)}%` },
  textProgress: { label: 'Text Progress', unit: '%', color: '#f43f5e', format: (v) => `${Math.round(v)}%` },
  filterIntensity: { label: 'Filter FX', unit: '%', color: '#e879f9', format: (v) => `${Math.round(v)}%` },
  graphProgress: { label: 'Graph Progress', unit: '%', color: '#10b981', format: (v) => `${Math.round(v)}%` },
  audioVolume: { label: 'Audio Volume', unit: '%', color: '#ec4899', format: (v) => `${Math.round(v)}%` },
  audioPitch: { label: 'Audio Pitch', unit: 'x', color: '#f472b6', format: (v) => `${v.toFixed(2)}x` },
  loopSpeed: { label: 'Loop Speed', unit: '/s', color: '#22d3ee', format: (v) => `${v.toFixed(2)}/s` },
  loopAmount: { label: 'Loop Strength', unit: '%', color: '#67e8f9', format: (v) => `${Math.round(v)}%` },
};

interface DraggingItem {
  layerId: string;
  prop: AnimatableProp;
  index: number;
  initialTime: number;
}

interface DraggingKeyframeState {
  primaryLayerId: string;
  primaryProp: AnimatableProp;
  primaryIndex: number;
  primaryStartTime: number;
  items: DraggingItem[];
}

interface DraggingLayerState {
  type: 'move' | 'trim-left' | 'trim-right';
  layerId: string;
  initialClientX: number;
  initialStartTime: number;
  initialEndTime: number;
  initialKeyframes: Partial<Record<AnimatableProp, { time: number; value: number }[]>>;
}

interface MarqueeBox {
  left: number;
  top: number;
  width: number;
  height: number;
}


interface TrackRowActions {
  select: (id: string) => void;
  selectAndExpand: (id: string) => void;
  toggleExpand: (id: string, e: React.MouseEvent) => void;
  startLayerMove: (e: React.MouseEvent, layerId: string, start: number, end: number) => void;
  startTrim: (e: React.MouseEvent, layerId: string, handle: 'left' | 'right', start: number, end: number) => void;
  startKeyframeDrag: (e: React.MouseEvent, layerId: string, prop: AnimatableProp, index: number, time: number) => void;
  setTime: (t: number) => void;
  toggleKeyframe: (layerId: string, prop: AnimatableProp) => void;
}

/**
 * One layer's track (master row + expanded property lanes). Memoized: it only re-renders
 * when its own layer, selection, expansion or (when expanded) the playhead changes.
 */
const TrackRow = React.memo(function TrackRow({
  layer,
  isSel,
  isFlash,
  isExpanded,
  duration,
  currentTime,
  selKeys,
  actions,
}: {
  layer: Layer;
  isSel: boolean;
  /** briefly pulses the row after it was selected elsewhere (canvas, layers panel) */
  isFlash: boolean;
  isExpanded: boolean;
  duration: number;
  currentTime: number;
  /** "|prop:index|prop:index|" for this layer's selected keyframes */
  selKeys: string;
  actions: TrackRowActions;
}) {
    const start = Math.max(0, layer.startTime ?? 0);
    const end = Math.min(duration, layer.endTime ?? duration);
    const layerLeftPct = (start / duration) * 100;
    const layerWidthPct = Math.max(0.4, ((end - start) / duration) * 100);

    // Active keyframed property tracks
    const activePropTracks = (
      Object.entries(layer.keyframes) as [AnimatableProp, Keyframe[]][]
    ).filter(([_, kfs]) => kfs && kfs.length > 0);

    // Flatten keyframes across all properties on this layer for the master row
    const masterDiamonds: { prop: AnimatableProp; index: number; time: number; value: number }[] = [];
    activePropTracks.forEach(([prop, kfs]) => {
      kfs.forEach((kf, idx) => {
        masterDiamonds.push({ prop, index: idx, time: kf.time, value: kf.value });
      });
    });

    return (
      <div
        key={layer.id}
        data-track-id={layer.id}
        className={`flex flex-col border-b border-[#242428]/80 ${isFlash ? 'mfx-track-flash' : ''}`}
      >
        {/* 1. Master Layer Row (h-9) */}
        <div className="flex h-9 group">
          {/* Left Track Names List */}
          <div
            onClick={() => actions.selectAndExpand(layer.id)}
            className={`track-title-cell w-64 border-r border-[#242428] px-2.5 flex items-center justify-between shrink-0 cursor-pointer transition ${
              isSel
                ? 'bg-purple-950/30 text-purple-200 border-l-2 border-purple-500'
                : 'bg-[#161619] text-zinc-400 hover:bg-[#1c1c20] hover:text-zinc-200'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={(e) => actions.toggleExpand(layer.id, e)}
                className="p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white transition cursor-pointer shrink-0"
                title={isExpanded ? 'Collapse property tracks' : 'Expand property tracks'}
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>

              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    layer.type === 'audio'
                      ? '#ec4899'
                      : layer.type === 'video'
                      ? '#38bdf8'
                      : layer.fill && layer.fill !== 'transparent'
                      ? layer.fill
                      : '#a855f7',
                }}
              />
              <span className="text-xs truncate font-medium max-w-[115px]">{layer.name}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {layer.type === 'audio' && (
                <Volume2 className="w-3 h-3 text-pink-400 shrink-0" />
              )}
              {activePropTracks.length > 0 && (
                <span
                  className="text-[9px] px-1 py-0.2 rounded font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30"
                  title={`${activePropTracks.length} properties keyframed on this layer`}
                >
                  {activePropTracks.length}
                </span>
              )}
              <span className="text-[10px] font-mono text-zinc-500">
                {layer.type === 'text'
                  ? 'text'
                  : layer.type === 'audio'
                  ? `SFX • ${layer.soundEffect || 'audio'}`
                  : layer.type === 'shape'
                  ? layer.shapeType || 'shape'
                  : layer.type === 'video'
                  ? 'video'
                  : 'image'}
              </span>
            </div>
          </div>

          {/* Right Lanes, Layer Bar & Master Keyframe Diamonds */}
          <div
            className={`flex-1 relative transition cursor-crosshair ${
              isSel ? 'bg-purple-950/15' : 'hover:bg-[#18181c]/60'
            }`}
          >
            {/* Horizontal Center Guide Line across full track */}
            <div className="absolute inset-y-0 left-0 right-0 flex items-center pointer-events-none">
              <div className="w-full h-[1px] bg-[#242428]/70"></div>
            </div>

            {/* After Effects Style Layer Bar */}
            <div
              onMouseDown={(e) => actions.startLayerMove(e, layer.id, start, end)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                actions.setTime(start);
              }}
              className={`layer-bar absolute top-1.5 bottom-1.5 rounded-sm flex items-center select-none group/bar transition-colors z-10 cursor-grab active:cursor-grabbing ${
                layer.type === 'audio'
                  ? isSel
                    ? 'bg-pink-600/90 hover:bg-pink-600 border border-pink-300 text-white shadow-md'
                    : 'bg-[#2b172a]/90 hover:bg-[#381c37] border border-pink-500/40 text-pink-200'
                  : isSel
                  ? 'bg-accent-900/80 hover:bg-accent-900 border border-accent-500 text-white'
                  : 'bg-[#252632]/90 hover:bg-[#2e303f] border border-[#3c3e52]/80 text-zinc-300'
              }`}
              style={{
                left: `${layerLeftPct}%`,
                width: `${layerWidthPct}%`,
              }}
              title={`${layer.name} (${start.toFixed(2)}s – ${end.toFixed(2)}s)`}
            >
              {/* Audio Waveform preview inside bar */}
              {layer.type === 'audio' && (
                <div className="absolute inset-y-1 left-2.5 right-2.5 flex items-center gap-[2px] opacity-35 pointer-events-none overflow-hidden">
                  {getWaveformPreview(layer.soundEffect || 'whoosh', 28).map((peak, pIdx) => (
                    <div
                      key={pIdx}
                      style={{ height: `${Math.max(2, Math.round(peak * 16))}px` }}
                      className="w-[2px] bg-pink-300 rounded-full shrink-0"
                    />
                  ))}
                </div>
              )}
              {/* Left Trim Handle */}
              <div
                onMouseDown={(e) => actions.startTrim(e, layer.id, 'left', start, end)}
                className="trim-handle absolute -left-1 inset-y-0 w-2.5 cursor-ew-resize flex items-center justify-center group-hover/bar:bg-white/20 hover:!bg-purple-400 rounded-l transition z-20"
                title={`Trim In-Point (${start.toFixed(2)}s)`}
              >
                <div className="w-0.5 h-3 bg-white/70 group-hover/bar:bg-white rounded-full"></div>
              </div>

              {/* Inner Label & Transition Badges */}
              <div className="flex-1 h-full px-2 flex items-center gap-1.5 overflow-hidden pointer-events-none">
                <span className="text-[11px] font-medium truncate tracking-tight">
                  {layer.name}
                </span>
                <span className="text-[9px] font-mono opacity-60 shrink-0 hidden sm:inline">
                  {(end - start).toFixed(1)}s
                </span>

                {/* Transition Badges */}
                {layer.fadeInOut && (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-amber-400/25 text-amber-200 font-mono font-medium shrink-0 flex items-center gap-0.5">
                    <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                    Fade
                  </span>
                )}
                {layer.scaleInOut && (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-cyan-400/25 text-cyan-200 font-mono font-medium shrink-0 flex items-center gap-0.5">
                    <Maximize2 className="w-2.5 h-2.5 text-cyan-300" />
                    Scale
                  </span>
                )}
                {layer.filterType && layer.filterType !== 'none' && (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-zinc-800/90 text-zinc-200 border border-zinc-700/70 font-mono font-medium shrink-0 flex items-center gap-0.5">
                    <Wand2 className="w-2.5 h-2.5 text-zinc-300" />
                    {layer.filterType === 'blackAndWhite' ? 'B&W' : layer.filterType}
                  </span>
                )}
              </div>

              {/* Right Trim Handle */}
              <div
                onMouseDown={(e) => actions.startTrim(e, layer.id, 'right', start, end)}
                className="trim-handle absolute -right-1 inset-y-0 w-2.5 cursor-ew-resize flex items-center justify-center group-hover/bar:bg-white/20 hover:!bg-purple-400 rounded-r transition z-20"
                title={`Trim Out-Point (${end.toFixed(2)}s)`}
              >
                <div className="w-0.5 h-3 bg-white/70 group-hover/bar:bg-white rounded-full"></div>
              </div>
            </div>

            {/* Master Summary Keyframe Diamonds */}
            {masterDiamonds.map((d, dIdx) => {
              const leftPct = Math.min(99.2, Math.max(0.5, (d.time / duration) * 100));
              const isKfSelected = selKeys.includes(`|${d.prop}:${d.index}|`);

              return (
                <div
                  key={`master_${d.prop}_${d.index}_${dIdx}`}
                  data-layer-id={layer.id}
                  data-prop={d.prop}
                  data-index={d.index}
                  data-time={d.time}
                  onMouseDown={(e) =>
                    actions.startKeyframeDrag(e, layer.id, d.prop, d.index, d.time)
                  }
                  title={`Summary: ${d.prop} @ ${d.time.toFixed(2)}s`}
                  className={`keyframe-diamond absolute top-1/2 cursor-pointer z-30 ${
                    isKfSelected
                      ? 'selected'
                      : 'bg-zinc-200 border border-zinc-950 hover:bg-white'
                  }`}
                  style={{ left: `${leftPct}%` }}
                />
              );
            })}
          </div>
        </div>

        {/* 2. Expanded Individual Property Tracks */}
        {isExpanded && (
          <div className="divide-y divide-[#1e1e24] bg-[#0c0c0f]">
            {activePropTracks.length === 0 ? (
              <div className="flex h-7 items-center pl-8 text-[10px] text-zinc-500 italic bg-[#0a0a0d]">
                No keyframed properties on this layer yet. Add keyframes at playhead or via inspector.
              </div>
            ) : (
              activePropTracks.map(([prop, kfs]) => {
                const meta = PROP_META[prop] || {
                  label: prop,
                  unit: '',
                  color: '#a855f7',
                  format: (v: number) => Number(v).toFixed(1),
                };
                const curVal = getInterpolatedValue(layer, prop, currentTime);
                const isKeyframedNow = hasKeyframeAtTime(layer, prop, currentTime);

                return (
                  <div key={`${layer.id}_sub_${prop}`} className="flex h-7 group/sub">
                    {/* Left Sub-Track Header & Value */}
                    <div
                      onClick={() => actions.select(layer.id)}
                      className="track-title-cell w-64 border-r border-[#242428] pl-7 pr-3 flex items-center justify-between shrink-0 bg-[#121215] hover:bg-[#16161b] cursor-pointer transition select-none"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="text-[11px] truncate font-medium text-zinc-300 group-hover/sub:text-white">
                          {meta.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono text-zinc-400">
                          {meta.format(curVal)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            actions.toggleKeyframe(layer.id, prop);
                          }}
                          title={`Toggle keyframe for ${meta.label} at playhead (${currentTime.toFixed(2)}s)`}
                          className="p-0.5 hover:scale-115 transition cursor-pointer"
                        >
                          <Diamond
                            className={`w-2.5 h-2.5 transition-colors ${
                              isKeyframedNow ? 'fill-current' : ''
                            }`}
                            style={{ color: isKeyframedNow ? meta.color : '#52525b' }}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Right Sub-Track Dedicated Lane */}
                    <div className="flex-1 relative transition bg-[#0d0d10] hover:bg-[#111115] cursor-crosshair">
                      {/* Thin Center Guide Line */}
                      <div className="absolute inset-y-0 left-0 right-0 flex items-center pointer-events-none">
                        <div className="w-full h-[1px] bg-[#1a1a20]"></div>
                      </div>

                      {/* Property-Specific Keyframe Diamonds */}
                      {kfs.map((kf, kfIdx) => {
                        const leftPct = Math.min(99.2, Math.max(0.5, (kf.time / duration) * 100));
                        const isKfSelected = selKeys.includes(`|${prop}:${kfIdx}|`);

                        return (
                          <div
                            key={`${prop}_${kfIdx}`}
                            data-layer-id={layer.id}
                            data-prop={prop}
                            data-index={kfIdx}
                            data-time={kf.time}
                            onMouseDown={(e) =>
                              actions.startKeyframeDrag(e, layer.id, prop, kfIdx, kf.time)
                            }
                            title={`${meta.label}: ${meta.format(kf.value)} @ ${kf.time.toFixed(2)}s`}
                            className={`keyframe-diamond absolute top-1/2 cursor-pointer z-30 transition-transform ${
                              isKfSelected
                                ? 'selected scale-125'
                                : 'border hover:scale-125 shadow-sm'
                            }`}
                            style={{
                              left: `${leftPct}%`,
                              backgroundColor: isKfSelected ? undefined : meta.color,
                              borderColor: isKfSelected ? undefined : '#09090b',
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
});

export function TimelineTracks() {
  const {
    layers,
    selectedLayerId,
    selectedLayerIds,
    selectLayer,
    updateLayer,
    selectedKeyframe,
    selectedKeyframes,
    selectKeyframe,
    selectMultipleKeyframes,
    clearSelectedKeyframes,
    deleteSelectedKeyframes,
    duration,
    currentTime,
    setCurrentTime,
    moveMultipleKeyframes,
    pausePlay,
    recordSnapshot,
    toggleKeyframe,
  } = useMotion();

  const [expandedLayerIds, setExpandedLayerIds] = useState<Set<string>>(new Set());
  const [draggingKf, setDraggingKf] = useState<DraggingKeyframeState | null>(null);
  const [draggingLayer, setDraggingLayer] = useState<DraggingLayerState | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<MarqueeBox | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Automatically expand layer when selected so property tracks are visible immediately
  useEffect(() => {
    if (selectedLayerId) {
      setExpandedLayerIds((prev) => {
        if (prev.has(selectedLayerId)) return prev;
        const next = new Set(prev);
        next.add(selectedLayerId);
        return next;
      });
    }
  }, [selectedLayerId]);

  // Bring the selected layer into view in the timeline and flash it, so it can be found
  // without scrolling when it was picked on the canvas or in the layers panel.
  const [flashId, setFlashId] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedLayerId) return;
    let flashTimer = 0;
    const raf = requestAnimationFrame(() => {
      const box = containerRef.current;
      const row = box?.querySelector<HTMLElement>(`[data-track-id="${CSS.escape(selectedLayerId)}"]`);
      if (!box || !row) return;
      const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      const masterRowH = 36;
      const visible = top >= box.scrollTop && top + masterRowH <= box.scrollTop + box.clientHeight;
      if (!visible) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        box.scrollTo({ top: Math.max(0, top - 8), behavior: reduce ? 'auto' : 'smooth' });
      }
      setFlashId(selectedLayerId);
      flashTimer = window.setTimeout(() => setFlashId(null), 900);
    });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(flashTimer);
    };
  }, [selectedLayerId]);

  const toggleExpandLayer = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedLayerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Handle clicking and dragging on a layer bar body to move layer in time
  const handleStartLayerMove = (
    e: React.MouseEvent,
    layerId: string,
    currentStartTime: number,
    currentEndTime: number
  ) => {
    // If clicked on trim handle or diamond, ignore
    if ((e.target as HTMLElement).closest('.trim-handle')) return;
    if ((e.target as HTMLElement).closest('.keyframe-diamond')) return;

    e.stopPropagation();
    pausePlay();
    selectLayer(layerId);

    const targetLayer = layers.find((l) => l.id === layerId);
    const initialKeyframes: Partial<Record<AnimatableProp, { time: number; value: number }[]>> = {};
    if (targetLayer) {
      (Object.entries(targetLayer.keyframes) as [AnimatableProp, { time: number; value: number }[]][]).forEach(
        ([prop, kfs]) => {
          if (kfs) {
            initialKeyframes[prop] = kfs.map((k) => ({ ...k }));
          }
        }
      );
    }

    setDraggingLayer({
      type: 'move',
      layerId,
      initialClientX: e.clientX,
      initialStartTime: currentStartTime,
      initialEndTime: currentEndTime,
      initialKeyframes,
    });
  };

  // Handle clicking and dragging on left or right trim handles
  const handleStartTrim = (
    e: React.MouseEvent,
    layerId: string,
    handle: 'left' | 'right',
    currentStartTime: number,
    currentEndTime: number
  ) => {
    e.stopPropagation();
    pausePlay();
    selectLayer(layerId);

    setDraggingLayer({
      type: handle === 'left' ? 'trim-left' : 'trim-right',
      layerId,
      initialClientX: e.clientX,
      initialStartTime: currentStartTime,
      initialEndTime: currentEndTime,
      initialKeyframes: {},
    });
  };

  // Handle clicking and dragging on a keyframe diamond
  const handleStartKeyframeDrag = (
    e: React.MouseEvent,
    layerId: string,
    prop: AnimatableProp,
    index: number,
    time: number
  ) => {
    e.stopPropagation();
    pausePlay();
    recordSnapshot();
    selectLayer(layerId);

    const isShiftOrCtrl = e.shiftKey || e.ctrlKey || e.metaKey;

    if (isShiftOrCtrl) {
      selectKeyframe({ layerId, prop, index }, true);
      return;
    }

    const isAlreadySelected = selectedKeyframes.some(
      (k) => k.layerId === layerId && k.prop === prop && k.index === index
    );

    let activeItems: DraggingItem[] = [];

    if (isAlreadySelected && selectedKeyframes.length > 1) {
      // Drag all selected keyframes together
      activeItems = selectedKeyframes.map((k) => {
        const lyr = layers.find((l) => l.id === k.layerId);
        const kf = lyr?.keyframes[k.prop]?.[k.index];
        return {
          layerId: k.layerId,
          prop: k.prop,
          index: k.index,
          initialTime: kf ? kf.time : time,
        };
      });
    } else {
      // Select only this keyframe and drag it
      selectKeyframe({ layerId, prop, index }, false);
      activeItems = [{ layerId, prop, index, initialTime: time }];
    }

    setDraggingKf({
      primaryLayerId: layerId,
      primaryProp: prop,
      primaryIndex: index,
      primaryStartTime: time,
      items: activeItems,
    });
    setCurrentTime(time);
  };

  // Continuous dragging of keyframe diamonds (single or multiple)
  useEffect(() => {
    if (!draggingKf) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const leftOffset = 256; // 16rem = w-64
      const tracksWidth = rect.width - leftOffset;
      if (tracksWidth <= 0) return;

      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - leftOffset) / tracksWidth));
      const targetTime = ratio * duration;
      const deltaTime = targetTime - draggingKf.primaryStartTime;

      const moves = draggingKf.items.map((it) => {
        const rawNewTime = it.initialTime + deltaTime;
        const clamped = Math.max(0, Math.min(duration, Math.round(rawNewTime * 20) / 20));
        return {
          layerId: it.layerId,
          prop: it.prop,
          index: it.index,
          newTime: clamped,
        };
      });

      moveMultipleKeyframes(moves, true);
      setCurrentTime(targetTime);
    };

    const handleGlobalMouseUp = () => {
      setDraggingKf(null);
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [draggingKf, duration, moveMultipleKeyframes, setCurrentTime]);

  // Continuous dragging of Layer Bar (Time Shift) or Trim Handles (In/Out Points)
  useEffect(() => {
    if (!draggingLayer) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const leftOffset = 256; // 16rem = w-64
      const tracksWidth = rect.width - leftOffset;
      if (tracksWidth <= 0) return;

      const dx = e.clientX - draggingLayer.initialClientX;
      const dt = (dx / tracksWidth) * duration;

      if (draggingLayer.type === 'move') {
        const span = draggingLayer.initialEndTime - draggingLayer.initialStartTime;
        let targetStart = draggingLayer.initialStartTime + dt;
        let targetEnd = targetStart + span;

        if (targetStart < 0) {
          targetStart = 0;
          targetEnd = targetStart + span;
        } else if (targetEnd > duration) {
          targetEnd = duration;
          targetStart = Math.max(0, targetEnd - span);
        }

        const appliedShift = targetStart - draggingLayer.initialStartTime;

        // Shift all keyframes proportionally from initial snapshot
        const shiftedKeyframes: Partial<Record<AnimatableProp, { time: number; value: number }[]>> = {};
        Object.entries(draggingLayer.initialKeyframes).forEach(([prop, kfs]) => {
          if (kfs) {
            shiftedKeyframes[prop as AnimatableProp] = kfs.map((kf) => ({
              ...kf,
              time: Math.max(0, Math.min(duration, Math.round((kf.time + appliedShift) * 20) / 20)),
            }));
          }
        });

        updateLayer(
          draggingLayer.layerId,
          {
            startTime: Math.round(targetStart * 20) / 20,
            endTime: Math.round(targetEnd * 20) / 20,
            keyframes: shiftedKeyframes,
          },
          true
        );
      } else if (draggingLayer.type === 'trim-left') {
        const rawNewStart = draggingLayer.initialStartTime + dt;
        const targetStart = Math.max(0, Math.min(draggingLayer.initialEndTime - 0.05, rawNewStart));
        updateLayer(
          draggingLayer.layerId,
          { startTime: Math.round(targetStart * 20) / 20 },
          true
        );
      } else if (draggingLayer.type === 'trim-right') {
        const rawNewEnd = draggingLayer.initialEndTime + dt;
        const targetEnd = Math.max(draggingLayer.initialStartTime + 0.05, Math.min(duration, rawNewEnd));
        updateLayer(
          draggingLayer.layerId,
          { endTime: Math.round(targetEnd * 20) / 20 },
          true
        );
      }
    };

    const handleGlobalMouseUp = () => {
      recordSnapshot();
      setDraggingLayer(null);
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [draggingLayer, duration, recordSnapshot, updateLayer]);

  // Box Selection (Marquee Drag) or Clicking in Empty Track Space
  const handleContainerMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // If clicking inside a diamond, layer bar, trim handle, or track title, ignore
      if ((e.target as HTMLElement).closest('.keyframe-diamond')) return;
      if ((e.target as HTMLElement).closest('.trim-handle')) return;
      if ((e.target as HTMLElement).closest('.layer-bar')) return;
      if ((e.target as HTMLElement).closest('.track-title-cell')) return;

      const container = containerRef.current;
      if (!container) return;

      pausePlay();

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const containerRect = container.getBoundingClientRect();
      const leftOffset = 256; // left track names column

      let isMarquee = false;

      const onMouseMove = (moveEvent: MouseEvent) => {
        const dx = moveEvent.clientX - startClientX;
        const dy = moveEvent.clientY - startClientY;

        if (!isMarquee && Math.hypot(dx, dy) > 4) {
          isMarquee = true;
        }

        if (isMarquee) {
          const clientMinX = Math.min(startClientX, moveEvent.clientX);
          const clientMaxX = Math.max(startClientX, moveEvent.clientX);
          const clientMinY = Math.min(startClientY, moveEvent.clientY);
          const clientMaxY = Math.max(startClientY, moveEvent.clientY);

          // Update visible marquee box relative to container
          const scrollLeft = container.scrollLeft;
          const scrollTop = container.scrollTop;

          setMarqueeBox({
            left: clientMinX - containerRect.left + scrollLeft,
            top: clientMinY - containerRect.top + scrollTop,
            width: clientMaxX - clientMinX,
            height: clientMaxY - clientMinY,
          });

          // Check intersection with all keyframe diamonds
          const diamondEls = container.querySelectorAll<HTMLElement>('.keyframe-diamond');
          const selected: SelectedKeyframeRef[] = [];

          diamondEls.forEach((el) => {
            const dRect = el.getBoundingClientRect();
            // Test intersection between diamond rect and marquee rect
            const intersects = !(
              dRect.right < clientMinX ||
              dRect.left > clientMaxX ||
              dRect.bottom < clientMinY ||
              dRect.top > clientMaxY
            );

            if (intersects) {
              const layerId = el.getAttribute('data-layer-id');
              const prop = el.getAttribute('data-prop') as AnimatableProp;
              const index = parseInt(el.getAttribute('data-index') || '-1', 10);

              if (layerId && prop && index !== -1) {
                selected.push({ layerId, prop, index });
              }
            }
          });

          selectMultipleKeyframes(selected);
        }
      };

      const onMouseUp = (upEvent: MouseEvent) => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        setMarqueeBox(null);

        // If it was a simple click without dragging:
        if (!isMarquee) {
          if (!upEvent.shiftKey && !upEvent.ctrlKey && !upEvent.metaKey) {
            clearSelectedKeyframes();
          }

          // Move playhead to clicked time if in lanes area
          const tracksWidth = containerRect.width - leftOffset;
          if (tracksWidth > 0 && upEvent.clientX >= containerRect.left + leftOffset) {
            const ratio = Math.max(
              0,
              Math.min(1, (upEvent.clientX - containerRect.left - leftOffset) / tracksWidth)
            );
            setCurrentTime(ratio * duration);
          }
        }
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [clearSelectedKeyframes, duration, pausePlay, selectMultipleKeyframes, setCurrentTime]
  );

  // Delete / Backspace for keyframes is handled centrally in Timeline/index.tsx (avoids double deletion)

  // Latest handler implementations, exposed to memoized rows through stable proxies
  const implRef = useRef<TrackRowActions | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { implRef.current = {
    select: (id) => selectLayer(id),
    selectAndExpand: (id) => {
      selectLayer(id);
      setExpandedLayerIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    },
    toggleExpand: toggleExpandLayer,
    startLayerMove: handleStartLayerMove,
    startTrim: handleStartTrim,
    startKeyframeDrag: handleStartKeyframeDrag,
    setTime: setCurrentTime,
    toggleKeyframe,
  }; });
  const rowActions = useMemo<TrackRowActions>(
    () => ({
      select: (...args) => implRef.current!.select(...args),
      selectAndExpand: (...args) => implRef.current!.selectAndExpand(...args),
      toggleExpand: (...args) => implRef.current!.toggleExpand(...args),
      startLayerMove: (...args) => implRef.current!.startLayerMove(...args),
      startTrim: (...args) => implRef.current!.startTrim(...args),
      startKeyframeDrag: (...args) => implRef.current!.startKeyframeDrag(...args),
      setTime: (...args) => implRef.current!.setTime(...args),
      toggleKeyframe: (...args) => implRef.current!.toggleKeyframe(...args),
    }),
    []
  );
  const selKeysByLayer = useMemo(() => {
    const map = new Map<string, string>();
    const add = (k: { layerId: string; prop: string; index: number }) =>
      map.set(k.layerId, (map.get(k.layerId) || '|') + `${k.prop}:${k.index}|`);
    selectedKeyframes.forEach(add);
    if (selectedKeyframe && !selectedKeyframes.some((k) => k.layerId === selectedKeyframe.layerId && k.prop === selectedKeyframe.prop && k.index === selectedKeyframe.index)) {
      add(selectedKeyframe);
    }
    return map;
  }, [selectedKeyframe, selectedKeyframes]);

  return (
    <div
      ref={containerRef}
      onMouseDown={handleContainerMouseDown}
      className="h-full overflow-y-auto divide-y divide-[#242428]/80 select-none bg-[#121215] relative"
    >
      {/* Box Selection Visual Marquee Overlay */}
      {marqueeBox && (
        <div
          className="absolute pointer-events-none border border-purple-400 bg-purple-500/25 rounded z-40 shadow-sm"
          style={{
            left: `${marqueeBox.left}px`,
            top: `${marqueeBox.top}px`,
            width: `${marqueeBox.width}px`,
            height: `${marqueeBox.height}px`,
          }}
        />
      )}

      {layers.length === 0 ? (
        <div className="h-full min-h-[80px] flex items-center justify-center text-zinc-500 text-xs py-8">
          No layers in scene yet. Add elements from the left panel.
        </div>
      ) : (
        layers.map((layer) => {
          const isExpanded = expandedLayerIds.has(layer.id);
          return (
            <TrackRow
              key={layer.id}
              layer={layer}
              isSel={layer.id === selectedLayerId || selectedLayerIds.includes(layer.id)}
              isFlash={layer.id === flashId}
              isExpanded={isExpanded}
              duration={duration}
              currentTime={isExpanded ? currentTime : 0}
              selKeys={selKeysByLayer.get(layer.id) || ''}
              actions={rowActions}
            />
          );
        })
      )}
    </div>
  );
}
