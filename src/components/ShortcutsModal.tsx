'use client';

import React, { useEffect, useState } from 'react';
import { Keyboard, X } from 'lucide-react';

const GROUPS: { title: string; color: string; items: [string, string][] }[] = [
  {
    title: 'Playback',
    color: '#a78bfa',
    items: [
      ['Space', 'Play / pause'],
      [', / .', 'Step one frame back / forward'],
      ['Home / End', 'Jump to start / end'],
    ],
  },
  {
    title: 'Editing',
    color: '#38bdf8',
    items: [
      ['Ctrl + Z', 'Undo'],
      ['Ctrl + Shift + Z / Ctrl + Y', 'Redo'],
      ['Ctrl + C / X / V', 'Copy / cut / paste layers'],
      ['Ctrl + D', 'Duplicate selection'],
      ['Ctrl + A', 'Select all layers'],
      ['Del / Backspace', 'Delete keyframes, else layers'],
      ['Esc', 'Clear selection'],
    ],
  },
  {
    title: 'Canvas',
    color: '#34d399',
    items: [
      ['Arrow keys', 'Nudge 1px (Shift = 10px)'],
      ['Shift / Ctrl + click', 'Add to selection'],
      ['Double-click text', 'Edit text inline'],
      ['S', 'Toggle snapping'],
      ['Ctrl + E', 'Merge selected layers'],
    ],
  },
  {
    title: 'Timeline',
    color: '#fbbf24',
    items: [
      ['[  /  ]', 'Set layer in / out point to playhead'],
      ['Ctrl + Shift + D', 'Split layer at playhead'],
    ],
  },
  {
    title: 'Project',
    color: '#f472b6',
    items: [
      ['Ctrl + S', 'Save project'],
      ['Ctrl + Shift + S', 'Save as'],
      ['Ctrl + O', 'Open project'],
      ['?', 'Show this panel'],
    ],
  },
];

/** Keyboard shortcut reference. Opens with "?" or the `motionfx-open-shortcuts` window event. */
export function ShortcutsModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.key === '?') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('motionfx-open-shortcuts', onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('motionfx-open-shortcuts', onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl border border-[var(--mfx-border)] bg-[#141417] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--mfx-border)]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-300 flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </span>
            <div>
              <div className="text-sm font-semibold text-white">Keyboard Shortcuts</div>
              <div className="text-[11px] text-zinc-500">Work faster in MotionFX Studio</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
          {GROUPS.map((g) => (
            <div key={g.title} className="rounded-xl bg-[#18181c] border border-[var(--mfx-border)] p-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] mb-2" style={{ color: g.color }}>
                {g.title}
              </div>
              <div className="space-y-1.5">
                {g.items.map(([k, d]) => (
                  <div key={k} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-zinc-300">{d}</span>
                    <span className="flex gap-1 shrink-0">
                      {k.split(' / ').map((part) => (
                        <kbd key={part} className="mfx-kbd">
                          {part}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
