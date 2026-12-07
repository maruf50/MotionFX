'use client';

import React, { useRef, useState } from 'react';
import { Diamond, Link2, Unlink2 } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import type { AnimatableProp } from '@/types/motion';
import { getBaseTransformAtTime, hasKeyframeAtTime } from '@/modules/keyframes/evaluator';

/**
 * Always-visible transform controls at the top of the Inspector: position, scale, rotation
 * and opacity. Type a value, or drag sideways on a label to scrub it (Shift = 10× faster).
 * Each property has its own keyframe toggle; values shown are the layer's own (pre-parent,
 * pre-preset) values at the playhead, so edits write exactly what you see.
 */
export function TransformQuickSection() {
  const { selectedLayer, currentTime, setAnimPropValue, toggleKeyframe, recordSnapshot } = useMotion();
  const [linkScale, setLinkScale] = useState(true);

  if (!selectedLayer) return null;
  const id = selectedLayer.id;
  const tr = getBaseTransformAtTime(selectedLayer, currentTime);
  const keyed = (p: AnimatableProp) => hasKeyframeAtTime(selectedLayer, p, currentTime);
  const animated = (p: AnimatableProp) => (selectedLayer.keyframes?.[p]?.length ?? 0) > 0;

  // Two-axis diamond: remove whichever axes are keyed here, otherwise key both.
  const togglePair = (a: AnimatableProp, b: AnimatableProp) => {
    const keyedHere = [a, b].filter(keyed);
    (keyedHere.length ? keyedHere : [a, b]).forEach((p) => toggleKeyframe(id, p));
  };

  const set = (p: AnimatableProp, v: number, skipSnapshot = false) => setAnimPropValue(id, p, v, skipSnapshot);
  const setScale = (axis: 'scaleX' | 'scaleY', pct: number, skipSnapshot = false) => {
    const v = Math.round(pct * 10) / 1000;
    if (linkScale) {
      // keep the current aspect ratio while scaling
      const other = axis === 'scaleX' ? 'scaleY' : 'scaleX';
      const ratio = tr[axis] !== 0 ? tr[other] / tr[axis] : 1;
      set(axis, v, skipSnapshot);
      set(other, Math.round(v * ratio * 1000) / 1000, true);
    } else {
      set(axis, v, skipSnapshot);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--mfx-border)] bg-[#121215] px-2 py-1.5 space-y-1" aria-label="Transform">
      <Row label="Position" keyedNow={keyed('x') || keyed('y')} animated={animated('x') || animated('y')}
        onKey={() => togglePair('x', 'y')}
      >
        <NumField axis="X" value={tr.x} step={1} onScrubStart={recordSnapshot} onChange={(v, s) => set('x', Math.round(v), s)} />
        <NumField axis="Y" value={tr.y} step={1} onScrubStart={recordSnapshot} onChange={(v, s) => set('y', Math.round(v), s)} />
      </Row>

      <Row label="Scale" keyedNow={keyed('scaleX') || keyed('scaleY')} animated={animated('scaleX') || animated('scaleY')}
        onKey={() => togglePair('scaleX', 'scaleY')}
      >
        <NumField axis="W" unit="%" value={tr.scaleX * 100} step={1} onScrubStart={recordSnapshot} onChange={(v, s) => setScale('scaleX', v, s)} />
        <button
          type="button"
          onClick={() => setLinkScale((x) => !x)}
          title={linkScale ? 'Width and height scale together (click to unlink)' : 'Width and height scale separately (click to link)'}
          aria-pressed={linkScale}
          className={`shrink-0 w-5 h-6 flex items-center justify-center rounded cursor-pointer transition ${
            linkScale ? 'text-zinc-200' : 'text-zinc-600 hover:text-zinc-300'
          }`}
        >
          {linkScale ? <Link2 className="w-3 h-3" /> : <Unlink2 className="w-3 h-3" />}
        </button>
        <NumField axis="H" unit="%" value={tr.scaleY * 100} step={1} onScrubStart={recordSnapshot} onChange={(v, s) => setScale('scaleY', v, s)} />
      </Row>

      <Row label="Rotation" keyedNow={keyed('rotation')} animated={animated('rotation')} onKey={() => toggleKeyframe(id, 'rotation')}>
        <NumField unit="°" value={tr.rotation} step={1} onScrubStart={recordSnapshot} onChange={(v, s) => set('rotation', Math.round(v * 10) / 10, s)} />
      </Row>

      <Row label="Opacity" keyedNow={keyed('opacity')} animated={animated('opacity')} onKey={() => toggleKeyframe(id, 'opacity')}>
        <NumField
          unit="%"
          value={tr.opacity * 100}
          step={1}
          min={0}
          max={100}
          onScrubStart={recordSnapshot}
          onChange={(v, s) => set('opacity', Math.round(Math.max(0, Math.min(100, v))) / 100, s)}
        />
      </Row>
    </div>
  );
}

function Row({
  label,
  keyedNow,
  animated,
  onKey,
  children,
}: {
  label: string;
  keyedNow: boolean;
  animated: boolean;
  onKey: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5 h-7">
      <button
        type="button"
        onClick={onKey}
        title={keyedNow ? `Remove ${label.toLowerCase()} keyframe at playhead` : `Add ${label.toLowerCase()} keyframe at playhead`}
        className={`shrink-0 w-4 h-4 flex items-center justify-center cursor-pointer transition ${
          keyedNow ? 'text-accent-400' : animated ? 'text-zinc-400 hover:text-zinc-100' : 'text-zinc-600 hover:text-zinc-300'
        }`}
      >
        <Diamond className={`w-2.5 h-2.5 ${keyedNow ? 'fill-current' : ''}`} />
      </button>
      <span className="w-[54px] shrink-0 text-[11px] text-zinc-400">{label}</span>
      <div className="flex-1 min-w-0 flex items-center gap-1">{children}</div>
    </div>
  );
}

/**
 * Number box with an optional axis letter. The letter (or unit) is a scrub handle: drag
 * left/right to change the value. Typing commits on Enter or blur; Escape cancels.
 */
function NumField({
  value,
  onChange,
  onScrubStart,
  axis,
  unit,
  step = 1,
  min,
  max,
}: {
  value: number;
  /** skipSnapshot is true for every scrub update after the first (one undo step per drag) */
  onChange: (v: number, skipSnapshot?: boolean) => void;
  onScrubStart: () => void;
  axis?: string;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
}) {
  const shown = Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
  const [draft, setDraft] = useState<string | null>(null);
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));

  const commit = () => {
    if (draft === null) return;
    const v = parseFloat(draft);
    setDraft(null);
    if (Number.isFinite(v) && v !== shown) onChange(clamp(v));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    drag.current = { x: e.clientX, start: shown, moved: false };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // pointer already released; the drag still works while the cursor stays on the handle
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 2) return;
    if (!d.moved) {
      d.moved = true;
      onScrubStart(); // one undo step for the whole drag
    }
    const speed = e.shiftKey ? 10 : 1;
    onChange(clamp(d.start + Math.round(dx / 2) * step * speed), true);
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  return (
    <div className="flex-1 min-w-0 flex items-center h-6 rounded-md bg-[#0c0c0e] border border-[#26262d] focus-within:border-accent-500 transition">
      {(axis || unit) && (
        <span
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="shrink-0 pl-1.5 pr-1 text-[10px] text-zinc-500 hover:text-zinc-200 cursor-ew-resize select-none touch-none"
          title="Drag to adjust (hold Shift for bigger steps)"
        >
          {axis ?? unit}
        </span>
      )}
      <input
        type="text"
        inputMode="decimal"
        value={draft ?? String(shown)}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => {
          setDraft(String(shown));
          e.currentTarget.select();
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') {
            setDraft(null);
            e.currentTarget.blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const next = clamp((draft !== null && Number.isFinite(parseFloat(draft)) ? parseFloat(draft) : shown) + delta);
            setDraft(String(Math.round(next * 10) / 10));
            onChange(next);
          }
        }}
        className="flex-1 min-w-0 w-full bg-transparent px-1 text-[11px] font-mono text-zinc-100 outline-none text-right"
      />
      {axis && unit && <span className="shrink-0 pr-1.5 text-[10px] text-zinc-600">{unit}</span>}
      {!axis && <span className="w-1.5 shrink-0" />}
    </div>
  );
}
