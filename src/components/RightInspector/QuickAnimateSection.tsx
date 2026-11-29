'use client';

import React, { useState } from 'react';
import { Zap, LogIn, LogOut, Sparkle } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { MOTION_PRESETS, PresetCategory } from '@/modules/presets/motionPresets';
import { InspectorSection, SliderRow, Segmented } from './ui';

const CATS: { id: PresetCategory; label: string; icon: typeof Zap; color: string; hint: string }[] = [
  { id: 'in', label: 'In', icon: LogIn, color: '#34d399', hint: 'Entrance — placed at the layer start' },
  { id: 'emphasis', label: 'Emphasis', icon: Sparkle, color: '#fbbf24', hint: 'Attention — placed at the playhead' },
  { id: 'out', label: 'Out', icon: LogOut, color: '#fb7185', hint: 'Exit — placed so it ends at the layer end' },
];

/**
 * One-click animation presets. Each preset writes real keyframes (with their own easing),
 * so results stay fully editable in the timeline. Works on one or many selected layers.
 */
export function QuickAnimateSection({ layerIds }: { layerIds?: string[] }) {
  const { selectedLayer, selectedLayerIds, applyMotionPreset } = useMotion();
  const [cat, setCat] = useState<PresetCategory>('in');
  const [duration, setDuration] = useState<number | null>(null);
  const [placement, setPlacement] = useState<'auto' | 'playhead'>('auto');
  const [stagger, setStagger] = useState(0.12);
  const [last, setLast] = useState<string | null>(null);

  const ids = layerIds ?? (selectedLayerIds.length > 0 ? selectedLayerIds : selectedLayer ? [selectedLayer.id] : []);
  if (ids.length === 0 || (selectedLayer?.type === 'audio' && ids.length === 1)) return null;
  const multi = ids.length > 1;
  const presets = MOTION_PRESETS.filter((p) => p.category === cat);
  const activeCat = CATS.find((c) => c.id === cat)!;

  return (
    <InspectorSection
      id="quick-animate"
      title="Quick Animate"
      icon={Zap}
      accent="emerald"
      badge={<span className="text-[9px] text-zinc-500 normal-case tracking-normal font-normal">1-click presets</span>}
    >
      <div className="grid grid-cols-3 gap-1">
        {CATS.map((c) => {
          const Icon = c.icon;
          const active = c.id === cat;
          return (
            <button
              key={c.id}
              type="button"
              title={c.hint}
              onClick={() => setCat(c.id)}
              className={`flex items-center justify-center gap-1 py-1 rounded-md text-[10.5px] font-semibold transition cursor-pointer border ${
                active ? 'text-white' : 'text-zinc-500 border-transparent hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
              style={active ? { background: `${c.color}1f`, borderColor: `${c.color}66`, color: c.color } : undefined}
            >
              <Icon className="w-3 h-3" /> {c.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              applyMotionPreset(ids, p.id, {
                duration: duration ?? p.defaultDuration,
                placement,
                stagger: multi ? stagger : 0,
              });
              setLast(p.label);
            }}
            title={`Apply "${p.label}" (${(duration ?? p.defaultDuration).toFixed(1)}s)`}
            className="group flex flex-col items-center gap-0.5 py-2 rounded-lg bg-[#121216] border border-[#24242c] hover:border-[var(--accent)] hover:bg-[#17171d] transition cursor-pointer"
          >
            <span className="text-base leading-none group-hover:scale-125 transition-transform">{p.emoji}</span>
            <span className="text-[10px] font-medium text-zinc-300 group-hover:text-white">{p.label}</span>
          </button>
        ))}
      </div>

      <SliderRow
        label="Duration"
        value={duration ?? presets[0]?.defaultDuration ?? 0.6}
        min={0.1}
        max={3}
        step={0.05}
        unit="s"
        onChange={(v) => setDuration(v)}
      />
      <Segmented
        label="Placement"
        value={placement}
        options={[
          { value: 'auto', label: activeCat.id === 'in' ? 'Layer start' : activeCat.id === 'out' ? 'Layer end' : 'Playhead', title: activeCat.hint },
          { value: 'playhead', label: 'At playhead' },
        ]}
        onChange={setPlacement}
      />
      {multi && (
        <SliderRow
          label={`Stagger (${ids.length} layers)`}
          value={stagger}
          min={0}
          max={1}
          step={0.02}
          unit="s"
          hint="Delay between each selected layer, top of the stack first"
          onChange={setStagger}
        />
      )}
      {last && (
        <div className="text-[10px] text-emerald-300/80">
          ✓ Applied “{last}” — keyframes are editable in the timeline (Ctrl+Z to undo).
        </div>
      )}
    </InspectorSection>
  );
}
