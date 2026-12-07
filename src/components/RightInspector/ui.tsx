'use client';

import React, { useState } from 'react';
import { ChevronDown, Diamond, LucideIcon } from 'lucide-react';

/**
 * Inspector panels used to be colour-coded by category. They now share the one
 * app accent so colour keeps its meaning (focus, selection, active state); the
 * names stay so existing `accent="…"` props keep compiling.
 */
const APP_ACCENT = 'var(--color-accent-400)';
export const ACCENTS = {
  violet: APP_ACCENT,
  sky: APP_ACCENT,
  pink: APP_ACCENT,
  amber: APP_ACCENT,
  emerald: APP_ACCENT,
  cyan: APP_ACCENT,
  orange: APP_ACCENT,
  rose: APP_ACCENT,
} as const;
export type AccentName = keyof typeof ACCENTS;

const OPEN_STATE_KEY = 'motionfx_inspector_sections';
function readOpenState(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(OPEN_STATE_KEY) || '{}');
  } catch {
    return {};
  }
}

interface SectionProps {
  id: string;
  title: string;
  icon?: LucideIcon;
  accent?: AccentName;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Collapsible inspector panel. Open/closed state persists per section id.
 */
export function InspectorSection({
  id,
  title,
  icon: Icon,
  accent = 'violet',
  badge,
  actions,
  defaultOpen = true,
  children,
}: SectionProps) {
  const [open, setOpen] = useState<boolean>(() => readOpenState()[id] ?? defaultOpen);
  const color = ACCENTS[accent];

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      try {
        const st = readOpenState();
        st[id] = next;
        localStorage.setItem(OPEN_STATE_KEY, JSON.stringify(st));
      } catch {}
      return next;
    });
  };

  return (
    <div
      className="mfx-panel rounded-lg overflow-hidden"
      style={{ ['--accent' as string]: color } as React.CSSProperties}
    >
      <div className="flex items-center gap-2 px-2.5 py-2 select-none">
        <button
          type="button"
          onClick={toggle}
          className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer group text-left"
        >
          <ChevronDown
            className={`w-3 h-3 text-zinc-500 group-hover:text-zinc-300 transition-transform ${open ? '' : '-rotate-90'}`}
          />
          {Icon && (
            <Icon className="w-3.5 h-3.5 shrink-0 text-zinc-500 group-hover:text-zinc-300" />
          )}
          <span className="text-[11px] font-semibold text-zinc-200 truncate">
            {title}
          </span>
          {badge}
        </button>
        {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
      </div>
      {open && <div className="px-2.5 pb-2.5 pt-0.5 space-y-2.5">{children}</div>}
    </div>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  decimals?: number;
  onChange: (v: number) => void;
  keyframed?: boolean;
  onToggleKeyframe?: () => void;
  hint?: string;
}

/**
 * Drop-in replacement for a bare <input type="range">: the same slider plus a number box.
 * The slider covers the usual range; typing goes past `max` without limit (and below `min`
 * when `min` is negative). Non-negative sliders keep `min` as their floor, since sizes,
 * counts and durations can't go below it. onChange receives an input-like event so
 * existing `(e) => parseFloat(e.target.value)` handlers keep working.
 */
export function RangeField({
  min,
  max,
  step,
  value,
  onChange,
  unit,
  className,
}: {
  min: number | string;
  max: number | string;
  step?: number | string;
  value: number | string;
  onChange: (e: { target: { value: string } }) => void;
  unit?: string;
  className?: string;
}) {
  const lo = Number(min);
  const hi = Number(max);
  const st = step === undefined ? 1 : Number(step);
  const num = Number(value);
  const shown = Number.isFinite(num) ? num : lo;
  const dec = st < 1 ? (st < 0.1 ? 2 : 1) : 0;
  const [draft, setDraft] = useState<string | null>(null);
  const emit = (v: number) => onChange({ target: { value: String(v) } });
  const commit = () => {
    if (draft === null) return;
    const v = parseFloat(draft);
    setDraft(null);
    if (!Number.isFinite(v)) return;
    emit(lo >= 0 ? Math.max(lo, v) : v);
  };
  return (
    <div className={`flex items-center gap-2 ${className ?? ''}`}>
      <input
        type="range"
        min={lo}
        max={Math.max(hi, shown)}
        step={st}
        value={shown}
        onChange={(e) => emit(parseFloat(e.target.value))}
        className="mfx-range flex-1 min-w-0"
      />
      <span className="flex items-center shrink-0">
        <input
          type="text"
          inputMode="decimal"
          value={draft ?? String(Number(shown.toFixed(dec)))}
          onFocus={(e) => {
            setDraft(String(Number(shown.toFixed(dec))));
            e.currentTarget.select();
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setDraft(null);
              e.currentTarget.blur();
            }
          }}
          className="mfx-num w-12 text-right"
          title={`Slider covers ${lo}–${hi}${unit ?? ''}; type any value${lo >= 0 ? ` from ${lo}` : ''}`}
        />
        {unit && <span className="text-[10px] text-zinc-500 ml-0.5">{unit}</span>}
      </span>
    </div>
  );
}


/** Label + live value + range slider with an editable numeric field. */
export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  decimals,
  onChange,
  keyframed,
  onToggleKeyframe,
  hint,
}: SliderRowProps) {
  const dec = decimals ?? (step < 1 ? (step < 0.1 ? 2 : 1) : 0);
  const safe = Number.isFinite(value) ? value : min;
  return (
    <div title={hint}>
      <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1 gap-2">
        <span className="flex items-center gap-1 truncate">
          {onToggleKeyframe && (
            <button
              type="button"
              onClick={onToggleKeyframe}
              className={`p-0.5 cursor-pointer transition ${keyframed ? 'text-[var(--accent)]' : 'text-zinc-600 hover:text-zinc-300'}`}
              title={`Toggle keyframe for ${label}`}
            >
              <Diamond className="w-2.5 h-2.5" style={keyframed ? { fill: 'currentColor' } : undefined} />
            </button>
          )}
          {label}
        </span>
        <span className="flex items-center gap-0.5">
          <input
            type="number"
            value={Number(safe.toFixed(dec))}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v)) onChange(v);
            }}
            className="mfx-num w-12 text-right"
          />
          {unit && <span className="text-[10px] text-zinc-500 w-3">{unit}</span>}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, safe))}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mfx-range w-full"
      />
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  icon?: LucideIcon;
  hint?: string;
}

/** Compact switch row. */
export function ToggleRow({ label, checked, onChange, icon: Icon, hint }: ToggleRowProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      title={hint}
      className="w-full flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer group py-0.5"
    >
      <span className="flex items-center gap-1.5 truncate">
        {Icon && <Icon className="w-3 h-3 text-zinc-500 group-hover:text-[var(--accent)]" />}
        {label}
      </span>
      <span
        className={`relative w-7 h-4 rounded-full transition-colors shrink-0 ${checked ? 'bg-[var(--accent)]' : 'bg-[#2a2a32]'}`}
      >
        <span
          className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${checked ? 'left-3.5' : 'left-0.5'}`}
        />
      </span>
    </button>
  );
}

interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  label?: string;
}

/** Pill-style segmented control. */
export function Segmented<T extends string>({ value, options, onChange, label }: SegmentedProps<T>) {
  return (
    <div>
      {label && <div className="text-[11px] text-zinc-400 mb-1">{label}</div>}
      <div className="flex p-0.5 rounded-md bg-[#101013] border border-[#26262d] gap-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`flex-1 px-1.5 py-1 rounded text-[10px] font-medium transition cursor-pointer truncate ${
              value === o.value
                ? 'bg-[#2e2e35] text-zinc-50'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface SelectRowProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}

export function SelectRow<T extends string>({ label, value, options, onChange }: SelectRowProps<T>) {
  return (
    <div className="flex items-center justify-between gap-2">
      <label className="text-[11px] text-zinc-400 shrink-0">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="mfx-input flex-1 min-w-0 max-w-[60%] cursor-pointer"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface ColorRowProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
}

/** Lightweight native colour row (hex). */
export function ColorRow({ label, value, onChange }: ColorRowProps) {
  const hex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000';
  return (
    <div className="flex items-center justify-between gap-2">
      <label className="text-[11px] text-zinc-400 shrink-0">{label}</label>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={hex}
          onChange={(e) => onChange(e.target.value)}
          className="w-6 h-6 rounded border border-[#2c2c34] bg-transparent cursor-pointer p-0"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mfx-input w-24 font-mono"
        />
      </div>
    </div>
  );
}

/** Small sub-heading inside a section. */
export function SubLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[9px] font-bold text-zinc-500 pt-1">{children}</div>
  );
}
