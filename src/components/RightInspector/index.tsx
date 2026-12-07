'use client';

import React, { useEffect, useState } from 'react';
import {
  Sliders,
  MousePointer,
  Layers,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Copy,
  Trash2,
  Paintbrush,
  Move3d,
  Wand2,
  Type,
  Image as ImageIcon,
  Film,
  Music,
  Shapes,
  Keyboard,
  PanelRightOpen,
  PanelRightClose,
} from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { Layer } from '@/types/motion';
import { TransformSection } from './TransformSection';
import { TransformQuickSection } from './TransformQuickSection';
import { ParentHierarchySection } from './ParentHierarchySection';
import { ShapeStyleSection } from './ShapeStyleSection';
import { BarInspectorSection } from './BarInspectorSection';
import { BranchingInspectorSection } from './BranchingInspectorSection';
import { PathFollowerInspectorSection } from './PathFollowerInspectorSection';
import { ArrayInspectorSection } from './ArrayInspectorSection';
import { CardInspectorSection } from './CardInspectorSection';
import { PathDrawInspectorSection } from './PathDrawInspectorSection';
import { ButtonInspectorSection } from './ButtonInspectorSection';
import { CursorInspectorSection } from './CursorInspectorSection';
import { GraphInspectorSection } from './GraphInspectorSection';
import { StickerInspectorSection } from './StickerInspectorSection';
import { VideoInspectorSection } from './VideoInspectorSection';
import { TextEffectSection } from './TextEffectSection';
import { MultiSelectSection } from './MultiSelectSection';
import { FilterInspectorSection } from './FilterInspectorSection';
import { AudioInspectorSection } from './AudioInspectorSection';
import { MotionBehaviorsSection } from './MotionBehaviorsSection';
import { AppearanceSection } from './AppearanceSection';
import { QuickAnimateSection } from './QuickAnimateSection';
import { LoopBehaviorSection, SelectedKeyframeSection } from './LoopBehaviorSection';
import { MotionTrailSection } from './MotionTrailSection';
import { ParticlesInspectorSection } from './ParticlesInspectorSection';
import { TimerInspectorSection } from './TimerInspectorSection';

interface RightInspectorProps {
  width?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

type InspectorTab = 'design' | 'motion' | 'effects';

const TABS: { id: InspectorTab; label: string; icon: typeof Sliders; color: string }[] = [
  { id: 'design', label: 'Design', icon: Paintbrush, color: '#38bdf8' },
  { id: 'motion', label: 'Motion', icon: Move3d, color: '#a78bfa' },
  { id: 'effects', label: 'Effects', icon: Wand2, color: '#f472b6' },
];

const SPECIAL_SHAPES = new Set([
  'bar',
  'branching',
  'pathFollower',
  'array',
  'card',
  'pathDraw',
  'button',
  'cursor',
  'graph',
  'particles',
  'timer',
]);

export function layerTypeVisual(layer: Layer): { icon: typeof Sliders; color: string; label: string } {
  if (layer.type === 'audio') return { icon: Music, color: '#f472b6', label: 'Audio' };
  if (layer.type === 'text') return { icon: Type, color: '#fbbf24', label: 'Text' };
  if (layer.type === 'image') return { icon: ImageIcon, color: '#34d399', label: layer.isSticker ? 'Sticker' : 'Image' };
  if (layer.type === 'video') return { icon: Film, color: '#38bdf8', label: 'Video' };
  if (layer.shapeType && SPECIAL_SHAPES.has(layer.shapeType))
    return { icon: Sliders, color: '#22d3ee', label: layer.shapeType };
  return { icon: Shapes, color: '#a78bfa', label: layer.shapeType || 'Shape' };
}

export function RightInspector({ width, collapsed = false, onToggleCollapse }: RightInspectorProps) {
  const {
    selectedLayer,
    selectedLayerIds,
    updateLayer,
    toggleLayerVisibility,
    toggleLayerLock,
    duplicateSelectedLayers,
    deleteLayer,
  } = useMotion();

  const [tab, setTab] = useState<InspectorTab>('design');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('motionfx_inspector_tab') as InspectorTab | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved && TABS.some((t) => t.id === saved)) setTab(saved);
    } catch {}
  }, []);
  const changeTab = (t: InspectorTab) => {
    setTab(t);
    try {
      localStorage.setItem('motionfx_inspector_tab', t);
    } catch {}
  };

  const isMultiSelect = selectedLayerIds.length > 1;
  const activeTab = TABS.find((t) => t.id === tab)!;
  const filterCount =
    (selectedLayer?.filters?.filter((f) => f.enabled !== false && f.type !== 'none').length ?? 0) +
    (selectedLayer?.echoEnabled ? 1 : 0);
  const behaviorCount = selectedLayer
    ? [
        selectedLayer.fadeInOut,
        selectedLayer.scaleInOut,
        selectedLayer.slideInOut,
        selectedLayer.wiggleEnabled,
        selectedLayer.loopBehavior && selectedLayer.loopBehavior !== 'none',
      ].filter(Boolean).length
    : 0;

  if (collapsed) {
    return (
      <aside className="w-[44px] mfx-sidebar border-l border-[var(--mfx-border)] flex flex-col items-center gap-1 py-2 shrink-0 z-20">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand inspector"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>
        {TABS.map((t) => {
          const TIcon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              title={t.label}
              onClick={() => {
                changeTab(t.id);
                onToggleCollapse?.();
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 cursor-pointer"
            >
              <TIcon className="w-4 h-4" style={{ color: t.color }} />
            </button>
          );
        })}
      </aside>
    );
  }

  return (
    <aside
      style={width ? { width: `${width}px` } : undefined}
      className={`${width ? '' : 'w-80 '}mfx-sidebar border-l border-[var(--mfx-border)] flex flex-col shrink-0 z-20 overflow-hidden`}
    >
      {/* Inspector Header */}
      <div className="h-10 px-3 border-b border-[var(--mfx-border)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          {isMultiSelect ? (
            <Layers className="w-3.5 h-3.5 text-violet-400" />
          ) : (
            <Sliders className="w-3.5 h-3.5 text-violet-400" />
          )}
          <span className="text-[11px] font-semibold text-zinc-300">
            {isMultiSelect ? `Selection (${selectedLayerIds.length})` : 'Inspector'}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('motionfx-open-shortcuts'))}
            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/5 cursor-pointer"
            title="Keyboard shortcuts (?)"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/5 cursor-pointer"
              title="Collapse inspector"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {isMultiSelect ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5" style={{ ['--accent' as string]: '#34d399' } as React.CSSProperties}>
          <QuickAnimateSection layerIds={selectedLayerIds} />
          <MultiSelectSection />
        </div>
      ) : !selectedLayer ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500 gap-3">
          <div className="w-14 h-14 rounded-2xl bg-violet-500 border border-white/5 flex items-center justify-center">
            <MousePointer className="w-6 h-6 text-violet-300/70" />
          </div>
          <p className="text-xs text-zinc-400 max-w-[220px] leading-relaxed">
            Select a layer on the canvas or in the layer stack to edit its design, motion and effects.
          </p>
          <div className="text-[10px] text-zinc-600">
            Press <kbd className="mfx-kbd">?</kbd> for keyboard shortcuts
          </div>
        </div>
      ) : (
        <>
          {/* Layer identity card */}
          {(() => {
            const v = layerTypeVisual(selectedLayer);
            const Icon = v.icon;
            return (
              <div className="px-3 pt-3 pb-2 space-y-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                    style={{ background: `${v.color}1f`, color: v.color, borderColor: `${v.color}40` }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={selectedLayer.name}
                      onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                      className="w-full bg-transparent border border-transparent hover:border-[var(--mfx-border)] focus:border-violet-500 focus:bg-[#101013] rounded px-1.5 py-0.5 text-[13px] font-semibold text-white outline-none"
                      title="Rename layer"
                    />
                    <div className="px-1.5 text-[10px] font-mono" style={{ color: v.color }}>
                      {v.label}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <HeaderBtn
                      title={selectedLayer.visible ? 'Hide layer' : 'Show layer'}
                      onClick={() => toggleLayerVisibility(selectedLayer.id)}
                      active={!selectedLayer.visible}
                    >
                      {selectedLayer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </HeaderBtn>
                    <HeaderBtn
                      title={selectedLayer.locked ? 'Unlock layer' : 'Lock layer'}
                      onClick={() => toggleLayerLock(selectedLayer.id)}
                      active={Boolean(selectedLayer.locked)}
                    >
                      {selectedLayer.locked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                    </HeaderBtn>
                    <HeaderBtn title="Duplicate (Ctrl+D)" onClick={duplicateSelectedLayers}>
                      <Copy className="w-3.5 h-3.5" />
                    </HeaderBtn>
                    <HeaderBtn title="Delete (Del)" danger onClick={() => deleteLayer(selectedLayer.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </HeaderBtn>
                  </div>
                </div>

                {selectedLayer.type !== 'audio' && <TransformQuickSection />}

                {selectedLayer.type !== 'audio' && (
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0e0e11] border border-[var(--mfx-border)]">
                    {TABS.map((t) => {
                      const TIcon = t.icon;
                      const isActive = tab === t.id;
                      const count = t.id === 'effects' ? filterCount : t.id === 'motion' ? behaviorCount : 0;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => changeTab(t.id)}
                          className={`relative flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                            isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.03]'
                          }`}
                          style={
                            isActive
                              ? { background: `${t.color}1c`, boxShadow: `inset 0 0 0 1px ${t.color}55` }
                              : undefined
                          }
                        >
                          <TIcon className="w-3.5 h-3.5" style={{ color: isActive ? t.color : undefined }} />
                          {t.label}
                          {count > 0 && (
                            <span
                              className="text-[9px] font-mono px-1 rounded-full leading-[14px]"
                              style={{ background: `${t.color}30`, color: t.color }}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          <div
            className="flex-1 overflow-y-auto px-3 pb-4 pt-1 space-y-2.5"
            style={{ ['--accent' as string]: activeTab.color } as React.CSSProperties}
          >
            {selectedLayer.type === 'audio' ? (
              <AudioInspectorSection />
            ) : tab === 'design' ? (
              <>
                {selectedLayer.shapeType === 'bar' && <BarInspectorSection />}
                {selectedLayer.shapeType === 'branching' && <BranchingInspectorSection />}
                {selectedLayer.shapeType === 'pathFollower' && <PathFollowerInspectorSection />}
                {selectedLayer.shapeType === 'array' && <ArrayInspectorSection />}
                {selectedLayer.shapeType === 'card' && <CardInspectorSection />}
                {selectedLayer.shapeType === 'pathDraw' && <PathDrawInspectorSection />}
                {selectedLayer.shapeType === 'button' && <ButtonInspectorSection />}
                {selectedLayer.shapeType === 'cursor' && <CursorInspectorSection />}
                {selectedLayer.shapeType === 'graph' && <GraphInspectorSection />}
                {selectedLayer.shapeType === 'particles' && <ParticlesInspectorSection />}
                {selectedLayer.shapeType === 'timer' && <TimerInspectorSection />}

                {selectedLayer.type === 'shape' && !SPECIAL_SHAPES.has(selectedLayer.shapeType || '') && (
                  <ShapeStyleSection />
                )}

                <TextEffectSection />

                {(selectedLayer.type === 'image' || selectedLayer.isSticker) && <StickerInspectorSection />}

                {selectedLayer.type === 'video' && <VideoInspectorSection />}

                <AppearanceSection />
              </>
            ) : tab === 'motion' ? (
              <>
                <SelectedKeyframeSection />
                <QuickAnimateSection />
                <TransformSection />
                <LoopBehaviorSection />
                <MotionBehaviorsSection />
                <ParentHierarchySection />
              </>
            ) : (
              <>
                <FilterInspectorSection />
                <MotionTrailSection />
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function HeaderBtn({
  children,
  onClick,
  title,
  active,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md transition cursor-pointer ${
        danger
          ? 'text-zinc-500 hover:text-red-400 hover:bg-red-500/10'
          : active
          ? 'text-amber-300 bg-amber-400/10'
          : 'text-zinc-500 hover:text-white hover:bg-white/5'
      }`}
    >
      {children}
    </button>
  );
}
