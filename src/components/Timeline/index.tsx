'use client';

import React, { useEffect, useRef } from 'react';
import { useMotion, useLiveTime } from '@/context/MotionContext';
import { TransportControls } from './TransportControls';
import { TimeRuler } from './TimeRuler';
import { TimelineTracks } from './TimelineTracks';

interface TimelineProps {
  height?: number;
}

/** Playhead line driven by the live time store — re-renders alone, every frame. */
const LivePlayhead = React.memo(function LivePlayhead({
  duration,
  onHandleMouseDown,
}: {
  duration: number;
  onHandleMouseDown: (e: React.MouseEvent) => void;
}) {
  const t = useLiveTime();
  const pct = Math.min(100, Math.max(0, (t / Math.max(0.001, duration)) * 100));
  return (
    <div
      className="absolute top-0 bottom-0 w-[2px] bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.7)] z-40 pointer-events-none"
      style={{ left: `calc(16rem + (100% - 16rem) * ${pct / 100})` }}
    >
      <div
        onMouseDown={onHandleMouseDown}
        title="Drag playhead to scrub timeline in realtime"
        className="w-4 h-5 -ml-[7px] bg-purple-600 hover:bg-purple-500 rounded-b-sm flex items-center justify-center shadow-lg shadow-purple-950/60 cursor-ew-resize pointer-events-auto hover:scale-110 transition-transform"
      >
        <div className="w-1 h-2.5 bg-white/95 rounded-full pointer-events-none"></div>
      </div>
    </div>
  );
});

export function Timeline({ height }: TimelineProps) {
  const {
    duration,
    togglePlay,
    pausePlay,
    setCurrentTime,
    selectedKeyframe,
    selectedKeyframes,
    deleteSelectedKeyframes,
    clearSelectedKeyframes,
    selectedLayerId,
    selectedLayerIds,
    selectLayer,
    selectAllLayers,
    deleteLayer,
    deleteLayersBatch,
    duplicateSelectedLayers,
    copySelectedLayers,
    pasteLayers,
    nudgeSelectedLayers,
    stepFrame,
    exportFps,
    undo,
    redo,
    importTemplateLayer,
    splitLayerAtCurrentTime,
    trimLayerInToCurrentTime,
    trimLayerOutToCurrentTime,
  } = useMotion();

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Playhead scrubber handle drag
  const handlePlayheadMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    pausePlay();

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!containerRef.current) return;
      // The right timeline area starts after the 16rem (256px) left track names
      const rect = containerRef.current.getBoundingClientRect();
      const leftOffset = 256; // 16rem
      const tracksWidth = rect.width - leftOffset;
      if (tracksWidth <= 0) return;

      const clickX = moveEvent.clientX - rect.left - leftOffset;
      const ratio = Math.max(0, Math.min(1, clickX / tracksWidth));
      setCurrentTime(ratio * duration);
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Global Keyboard Shortcuts (single source of truth for editing keys)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const activeTag = active?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag || '') || active?.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Undo / Redo
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      // Split Layer at playhead (Ctrl+Shift+D)
      if (mod && e.shiftKey && key === 'd') {
        e.preventDefault();
        if (selectedLayerId) splitLayerAtCurrentTime(selectedLayerId);
        return;
      }
      // Duplicate selection (Ctrl+D)
      if (mod && key === 'd') {
        e.preventDefault();
        duplicateSelectedLayers();
        return;
      }
      // Clipboard
      if (mod && key === 'c') {
        if (window.getSelection()?.toString()) return;
        e.preventDefault();
        copySelectedLayers();
        return;
      }
      if (mod && key === 'x') {
        e.preventDefault();
        if (copySelectedLayers() > 0) {
          deleteLayersBatch(selectedLayerIds.length > 0 ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : []);
        }
        return;
      }
      if (mod && key === 'v') {
        e.preventDefault();
        pasteLayers();
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        selectAllLayers();
        return;
      }
      if (mod) return;

      // Set In / Out points to playhead
      if (e.key === '[') {
        e.preventDefault();
        if (selectedLayerId) trimLayerInToCurrentTime(selectedLayerId);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        if (selectedLayerId) trimLayerOutToCurrentTime(selectedLayerId);
        return;
      }

      // Nudge (Shift = 10px)
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (arrows[e.key] && (selectedLayerId || selectedLayerIds.length > 0)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        nudgeSelectedLayers(arrows[e.key][0] * step, arrows[e.key][1] * step);
        return;
      }

      // Frame stepping & jumps
      if (e.key === ',' || e.key === '<') {
        e.preventDefault();
        stepFrame(-1);
        return;
      }
      if (e.key === '.' || e.key === '>') {
        e.preventDefault();
        stepFrame(1);
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        pausePlay();
        setCurrentTime(0);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        pausePlay();
        setCurrentTime(duration);
        return;
      }

      if (e.key === 'Escape') {
        clearSelectedKeyframes();
        selectLayer(null);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'Delete' || e.code === 'Backspace') {
        e.preventDefault();
        if (selectedKeyframes.length > 0 || selectedKeyframe) {
          // Keyframes take priority over layers
          deleteSelectedKeyframes();
        } else if (selectedLayerIds.length > 1) {
          deleteLayersBatch(selectedLayerIds);
        } else if (selectedLayerId) {
          deleteLayer(selectedLayerId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    togglePlay,
    pausePlay,
    setCurrentTime,
    duration,
    selectedKeyframe,
    selectedKeyframes,
    deleteSelectedKeyframes,
    selectedLayerId,
    selectedLayerIds,
    deleteLayer,
    deleteLayersBatch,
    undo,
    redo,
    splitLayerAtCurrentTime,
    trimLayerInToCurrentTime,
    trimLayerOutToCurrentTime,
    duplicateSelectedLayers,
    copySelectedLayers,
    pasteLayers,
    selectAllLayers,
    nudgeSelectedLayers,
    stepFrame,
    clearSelectedKeyframes,
    selectLayer,
  ]);

  return (
    <section
      style={height ? { height: `${height}px` } : undefined}
      className={`${height ? '' : 'h-64 '}bg-[#141417] border-t border-[#242428] flex flex-col shrink-0 z-30 select-none`}
    >
      <TransportControls />

      <div
        ref={containerRef}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const templateData =
            e.dataTransfer.getData('motionfx-template-layer') ||
            e.dataTransfer.getData('application/json');
          if (templateData && containerRef.current) {
            try {
              const parsed = JSON.parse(templateData);
              if (parsed) {
                const rect = containerRef.current.getBoundingClientRect();
                const leftOffset = 256;
                const tracksWidth = rect.width - leftOffset;
                const clickX = e.clientX - rect.left - leftOffset;
                const ratio = Math.max(0, Math.min(1, clickX / Math.max(1, tracksWidth)));
                const dropTime = Math.round(ratio * duration * 20) / 20;
                importTemplateLayer(parsed, dropTime);
                setCurrentTime(dropTime);
              }
            } catch (err) {
              console.error('Failed to parse dropped template layer onto timeline:', err);
            }
          }
        }}
        className="flex-1 flex min-h-0 overflow-hidden relative"
      >
        <div className="flex-1 flex flex-col min-w-0 relative">
          {/* Top Sticky Header: Track Header + TimeRuler */}
          <div className="h-7 shrink-0 flex items-center border-b border-[#242428] bg-[#121214] z-20">
            {/* Left track names spacer alignment with TimeRuler */}
            <div className="w-64 border-r border-[#242428] bg-[#161619] shrink-0 h-full px-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <span>Timeline Tracks</span>
              <span className="font-mono text-purple-400">FPS: {exportFps}</span>
            </div>

            {/* Right ruler pane */}
            <div className="flex-1 min-w-0 h-full">
              <TimeRuler />
            </div>
          </div>

          {/* Timeline Tracks Lane area (Scrollable) */}
          <div className="flex-1 min-h-0 overflow-hidden relative">
            <TimelineTracks />
          </div>

          {/* Purple Playhead Indicator Line (follows the live time without re-rendering the timeline) */}
          <LivePlayhead duration={duration} onHandleMouseDown={handlePlayheadMouseDown} />
        </div>
      </div>
    </section>
  );
}
