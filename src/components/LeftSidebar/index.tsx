'use client';

import React, { useState } from 'react';
import { Sparkles, Layers, LayoutTemplate, PanelLeftClose, PanelLeftOpen, Keyboard } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { AddElementsPanel } from './AddElementsPanel';
import { LayersStackPanel } from './LayersStackPanel';
import { TemplatesBrowserPanel } from './TemplatesBrowserPanel';

type SidebarTab = 'elements' | 'layers' | 'templates';

interface LeftSidebarProps {
  width?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const RAIL_ITEMS: { id: SidebarTab; label: string; icon: typeof Sparkles; color: string; hint: string }[] = [
  { id: 'elements', label: 'Create', icon: Sparkles, color: '#a78bfa', hint: 'Add shapes, text, motion elements & media' },
  { id: 'layers', label: 'Layers', icon: Layers, color: '#38bdf8', hint: 'Manage, group & reorder scene layers' },
  { id: 'templates', label: 'Library', icon: LayoutTemplate, color: '#34d399', hint: 'Browse templates & drag layers into the scene' },
];

export function LeftSidebar({ width, collapsed = false, onToggleCollapse }: LeftSidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>('elements');
  const { layers } = useMotion();

  const selectTab = (t: SidebarTab) => {
    if (collapsed) onToggleCollapse?.();
    setActiveTab(t);
  };

  const active = RAIL_ITEMS.find((r) => r.id === activeTab)!;

  return (
    <aside
      style={!collapsed && width ? { width: `${width + 52}px` } : undefined}
      className={`${collapsed ? 'w-[52px]' : width ? '' : 'w-80'} mfx-sidebar border-r border-[var(--mfx-border)] flex shrink-0 z-20 overflow-hidden select-none`}
    >
      {/* Vertical icon rail */}
      <nav className="w-[52px] shrink-0 flex flex-col items-center gap-1 py-2 bg-[#0e0e11] border-r border-[var(--mfx-border)]">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id && !collapsed;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              title={item.hint}
              className={`relative w-11 py-1.5 rounded-lg flex flex-col items-center gap-0.5 transition cursor-pointer ${
                isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04]'
              }`}
              style={isActive ? { background: `${item.color}1a` } : undefined}
            >
              {isActive && (
                <span className="absolute -left-[4px] top-1.5 bottom-1.5 w-[3px] rounded-r" style={{ background: item.color }} />
              )}
              <Icon className="w-4 h-4" style={{ color: isActive ? item.color : undefined }} />
              <span className="text-[9px] font-medium tracking-wide">{item.label}</span>
              {item.id === 'layers' && layers.length > 0 && (
                <span
                  className="absolute top-0.5 right-0.5 text-[8px] font-mono min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center"
                  style={{ background: `${item.color}33`, color: item.color }}
                >
                  {layers.length}
                </span>
              )}
            </button>
          );
        })}

        <div className="flex-1" />

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('motionfx-open-shortcuts'))}
          title="Keyboard shortcuts (?)"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] cursor-pointer"
        >
          <Keyboard className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand panel' : 'Collapse panel'}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] cursor-pointer"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </nav>

      {/* Panel content */}
      {!collapsed && (
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="h-10 px-3 flex items-center justify-between border-b border-[var(--mfx-border)] shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-300 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: active.color }} />
              {active.id === 'elements' ? 'Create Elements' : active.id === 'layers' ? 'Scene Layers' : 'Template Library'}
            </span>
          </div>

          {activeTab === 'elements' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <AddElementsPanel />
              <LayersStackPanel />
            </div>
          )}

          {activeTab === 'layers' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <LayersStackPanel />
            </div>
          )}

          {activeTab === 'templates' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <TemplatesBrowserPanel />
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
