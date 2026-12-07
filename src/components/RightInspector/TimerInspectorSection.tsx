'use client';

import React, { useState } from 'react';
import { Timer, Gauge } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { Layer, TimerDigitAnim, TimerFormat, TimerMode, TimerStyle } from '@/types/motion';
import { getTimerState } from '@/modules/renderers/timer';
import { GoogleFontPicker } from '@/components/common/GoogleFontPicker';
import { ColorPickerWithAlpha } from './ColorPickerWithAlpha';
import { InspectorSection, SliderRow, ToggleRow, Segmented, SelectRow, SubLabel } from './ui';

/** 90 → "1:30", 3725 → "1:02:05", 90061 → "1d 1:01:01" */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mmss = `${h || d ? String(m).padStart(2, '0') : m}:${String(r).padStart(2, '0')}`;
  if (d) return `${d}d ${h}:${mmss}`;
  return h ? `${h}:${mmss}` : mmss;
}

/** Accepts "90", "1:30", "1:02:05", "2d 4:00:00", "1h 30m", "45s". Returns seconds or null. */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  let days = 0;
  let rest = t;
  const dm = rest.match(/^(\d+)\s*d\s*(.*)$/);
  if (dm) {
    days = parseInt(dm[1], 10);
    rest = dm[2].trim();
  }
  if (!rest) return days * 86400;
  if (/^[\d:.]+$/.test(rest)) {
    const parts = rest.split(':').map(Number);
    if (parts.some((p) => !Number.isFinite(p))) return null;
    return days * 86400 + parts.reduce((acc, p) => acc * 60 + p, 0);
  }
  const units = [...rest.matchAll(/(\d+(?:\.\d+)?)\s*(h|m|s)/g)];
  if (!units.length) return null;
  const mult = { h: 3600, m: 60, s: 1 } as const;
  return days * 86400 + units.reduce((acc, u) => acc + parseFloat(u[1]) * mult[u[2] as 'h' | 'm' | 's'], 0);
}

function DurationField({ label, value, onChange, hint }: { label: string; value: number; onChange: (v: number) => void; hint?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = parseDuration(draft);
    setDraft(null);
    if (v !== null) onChange(Math.max(0, v));
  };
  return (
    <div className="flex items-center justify-between gap-2" title={hint}>
      <label className="text-[11px] text-zinc-400 shrink-0">{label}</label>
      <input
        type="text"
        value={draft ?? formatDuration(value)}
        onFocus={(e) => {
          setDraft(formatDuration(value));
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
          e.stopPropagation(); // keep editor shortcuts out of the field
        }}
        placeholder="mm:ss"
        className="mfx-input w-28 text-right font-mono"
      />
    </div>
  );
}

const PRESETS: { label: string; seconds: number }[] = [
  { label: '10s', seconds: 10 },
  { label: '30s', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '5m', seconds: 300 },
  { label: '1h', seconds: 3600 },
  { label: '24h', seconds: 86400 },
];

const FORMATS: { value: TimerFormat; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'ss', label: 'Seconds (SS)' },
  { value: 'mm:ss', label: 'MM:SS' },
  { value: 'hh:mm:ss', label: 'HH:MM:SS' },
  { value: 'dd:hh:mm:ss', label: 'DD:HH:MM:SS' },
];

const WEIGHTS = ['400', '500', '600', '700', '800', '900'] as const;

export function TimerInspectorSection() {
  const { selectedLayer, updateLayer, currentTime, duration } = useMotion();
  if (!selectedLayer || selectedLayer.shapeType !== 'timer') return null;
  const L = selectedLayer;
  const set = (u: Partial<Layer>) => updateLayer(L.id, u);

  const mode: TimerMode = L.timerMode ?? 'countdown';
  const countdown = mode === 'countdown';
  const start = L.timerStart ?? (countdown ? 10 : 0);
  const end = L.timerEnd ?? 0;
  const speed = L.timerSpeed ?? 1;
  const style: TimerStyle = L.timerStyle ?? 'cards';
  const st = getTimerState(L, currentTime);

  // How long the timer needs on the timeline, and how long the layer actually is.
  const span = countdown ? start - Math.min(start, end) : end > start ? end - start : 0;
  const layerLen = Math.max(0.1, (L.endTime ?? duration) - (L.startTime ?? 0));
  // finish a little before the layer ends so the final value (e.g. 00:00) is actually seen
  const hold = Math.min(0.5, layerLen * 0.1);

  const switchMode = (m: TimerMode) => {
    if (m === mode) return;
    // swap start/end so the same range runs the other way
    set({ timerMode: m, timerStart: end, timerEnd: start });
  };
  const applyPreset = (seconds: number) =>
    countdown ? set({ timerStart: seconds, timerEnd: 0 }) : set({ timerStart: 0, timerEnd: seconds });

  return (
    <InspectorSection
      id="timer"
      title="Timer"
      icon={Timer}
      badge={
        <span className="ml-auto text-[10px] font-mono text-zinc-400 tabular-nums">
          {formatDuration(st.shown)}
          {st.done ? ' · done' : ''}
        </span>
      }
    >
      <Segmented<TimerMode>
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'countdown', label: 'Countdown', title: 'Counts down from the start value' },
          { value: 'countup', label: 'Count up', title: 'Stopwatch: counts up from the start value' },
        ]}
      />

      <div className="space-y-1.5">
        <DurationField
          label={countdown ? 'Count down from' : 'Start at'}
          value={start}
          onChange={(v) => set({ timerStart: v })}
          hint='Type seconds or a time: "90", "1:30", "1:00:00", "2d 4:00:00", "1h 30m"'
        />
        <DurationField
          label={countdown ? 'Stop at' : 'Stop at (0 = never)'}
          value={end}
          onChange={(v) => set({ timerEnd: v })}
          hint={countdown ? 'Usually 0:00' : 'The stopwatch holds at this time; 0 keeps counting'}
        />
        <div className="grid grid-cols-6 gap-1">
          {PRESETS.map((p) => {
            const active = (countdown ? start : end) === p.seconds;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p.seconds)}
                className={`py-1 rounded text-[10px] font-mono border transition cursor-pointer ${
                  active
                    ? 'bg-white/[0.08] border-zinc-500 text-white'
                    : 'bg-[#121214] border-[#2c2c32] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <SliderRow
        label="Speed"
        value={speed}
        min={0.1}
        max={10}
        step={0.1}
        unit="×"
        onChange={(v) => set({ timerSpeed: Math.max(0.01, v) })}
        hint="Timer seconds per real second. 1× is real time; 60× runs a minute every second."
      />
      {span > 0 && (
        <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
          <span>
            Runs {formatDuration(span / speed)} on the timeline · layer is {layerLen.toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={() => set({ timerSpeed: Number((span / Math.max(0.05, layerLen - hold)).toFixed(3)) })}
            className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#2c2c32] bg-[#121214] text-zinc-300 hover:text-white cursor-pointer"
            title={`Set the speed so the timer reaches its end just before the layer ends, then holds for ${hold.toFixed(1)}s`}
          >
            <Gauge className="w-3 h-3" /> Fit to layer
          </button>
        </div>
      )}

      <SubLabel>DISPLAY</SubLabel>
      <SelectRow<TimerFormat> label="Format" value={L.timerFormat ?? 'auto'} options={FORMATS} onChange={(v) => set({ timerFormat: v })} />
      <ToggleRow label="Show hundredths (.00)" checked={L.timerShowMs ?? false} onChange={(v) => set({ timerShowMs: v })} />
      <ToggleRow label="Unit labels (MIN, SEC…)" checked={L.timerShowLabels ?? true} onChange={(v) => set({ timerShowLabels: v })} />

      <Segmented<TimerStyle>
        label="Style"
        value={style}
        onChange={(v) => set({ timerStyle: v })}
        options={[
          { value: 'plain', label: 'Plain', title: 'Digits only' },
          { value: 'cards', label: 'Cards', title: 'A panel behind each group' },
          { value: 'flip', label: 'Flip', title: 'Split-flap clock cards' },
          { value: 'ring', label: 'Ring', title: 'Digits inside a progress ring' },
        ]}
      />
      {style !== 'flip' && (
        <Segmented<TimerDigitAnim>
          label="Digit change"
          value={L.timerDigitAnim ?? 'roll'}
          onChange={(v) => set({ timerDigitAnim: v })}
          options={[
            { value: 'none', label: 'Cut' },
            { value: 'roll', label: 'Roll' },
            { value: 'pop', label: 'Pop' },
          ]}
        />
      )}

      <SubLabel>TYPE</SubLabel>
      <GoogleFontPicker value={L.fontFamily || 'Inter'} onChange={(fontFamily) => set({ fontFamily })} compact />
      <SelectRow
        label="Weight"
        value={String(L.fontWeight ?? 700) as (typeof WEIGHTS)[number]}
        options={WEIGHTS.map((w) => ({ value: w, label: w }))}
        onChange={(v) => set({ fontWeight: Number(v) })}
      />
      <SliderRow label="Size" value={L.timerFontSize ?? 56} min={12} max={200} unit="px" onChange={(v) => set({ timerFontSize: Math.max(4, v) })} />

      <SubLabel>COLOURS</SubLabel>
      <ColorPickerWithAlpha label="Digits" color={L.timerColor || '#ffffff'} onChange={(c) => set({ timerColor: c })} />
      {(L.timerShowLabels ?? true) && (
        <ColorPickerWithAlpha label="Labels" color={L.timerLabelColor || 'rgba(255,255,255,0.55)'} onChange={(c) => set({ timerLabelColor: c })} />
      )}
      {(style === 'cards' || style === 'flip') && (
        <>
          <ColorPickerWithAlpha label="Cards" color={L.timerCardColor || '#1c1c24'} onChange={(c) => set({ timerCardColor: c })} />
          <SliderRow label="Corner radius" value={L.borderRadius ?? 12} min={0} max={60} unit="px" onChange={(v) => set({ borderRadius: Math.max(0, v) })} />
        </>
      )}
      {style === 'ring' && (
        <>
          <ColorPickerWithAlpha label="Ring" color={L.timerRingColor || L.fill || '#8b5cf6'} onChange={(c) => set({ timerRingColor: c })} />
          <ColorPickerWithAlpha label="Ring track" color={L.timerTrackColor || 'rgba(255,255,255,0.12)'} onChange={(c) => set({ timerTrackColor: c })} />
          <SliderRow label="Ring thickness" value={L.timerRingThickness ?? 8} min={1} max={40} unit="px" onChange={(v) => set({ timerRingThickness: Math.max(1, v) })} />
        </>
      )}

      <SubLabel>ENDING</SubLabel>
      {countdown && (
        <>
          <SliderRow
            label="Warning at (0 = off)"
            value={L.timerWarnAt ?? 0}
            min={0}
            max={60}
            unit="s"
            onChange={(v) => set({ timerWarnAt: Math.max(0, v) })}
            hint="Digits turn the warning colour for the last seconds"
          />
          {(L.timerWarnAt ?? 0) > 0 && (
            <ColorPickerWithAlpha label="Warning colour" color={L.timerWarnColor || '#f43f5e'} onChange={(c) => set({ timerWarnColor: c })} />
          )}
        </>
      )}
      <ToggleRow label="Blink when finished" checked={L.timerEndBlink ?? false} onChange={(v) => set({ timerEndBlink: v })} />
    </InspectorSection>
  );
}
