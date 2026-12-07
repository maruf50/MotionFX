'use client';

import React, { useState } from 'react';
import { Shapes, Layers, LayoutTemplate, PanelLeftClose, PanelLeftOpen, Keyboard, Wand } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { AddElementsPanel } from './AddElementsPanel';
import { LayersStackPanel } from './LayersStackPanel';
import { TemplatesBrowserPanel } from './TemplatesBrowserPanel';
import { AIGeneratePanel } from './AIGeneratePanel';

type SidebarTab = 'elements' | 'layers' | 'templates' | 'ai';

interface LeftSidebarProps {
  width?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const RAIL_ITEMS: { id: SidebarTab; label: string; title: string; icon: typeof Shapes; hint: string }[] = [
  { id: 'elements', label: 'Create', title: 'Create', icon: Shapes, hint: 'Add shapes, text, motion elements and media' },
  { id: 'layers', label: 'Layers', title: 'Layers', icon: Layers, hint: 'Manage, group and reorder layers' },
  { id: 'templates', label: 'Library', title: 'Template library', icon: LayoutTemplate, hint: 'Browse templates and drag layers into the scene' },
  { id: 'ai', label: 'AI', title: 'Generate with AI', icon: Wand, hint: 'Generate a scene from a prompt with Claude, ChatGPT, Gemini or DeepSeek' },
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
                isActive ? 'text-white bg-white/[0.07]' : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04]'
              }`}
            >
              {isActive && (
                <span className="absolute -left-[4px] top-1.5 bottom-1.5 w-[2px] rounded-r bg-accent-500" />
              )}
              <Icon className="w-4 h-4" />
              <span className="text-[9px] font-medium">{item.label}</span>
              {item.id === 'layers' && layers.length > 0 && (
                <span
                  className="absolute top-0.5 right-0.5 text-[8px] font-mono min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center bg-zinc-800 text-zinc-300"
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
            <span className="text-[12px] font-semibold text-zinc-200">{active.title}</span>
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

          {activeTab === 'ai' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <AIGeneratePanel />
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
