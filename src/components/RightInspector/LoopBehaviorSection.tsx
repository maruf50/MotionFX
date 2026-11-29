'use client';

import React from 'react';
import { Repeat, Diamond } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { EasingType, LoopBehavior } from '@/types/motion';
import { EASING_OPTIONS } from '@/modules/easing/easings';
import { InspectorSection, SliderRow, SelectRow } from './ui';

const LOOPS: { id: LoopBehavior; label: string; emoji: string }[] = [
  { id: 'none', label: 'None', emoji: '⏹️' },
  { id: 'pulse', label: 'Pulse', emoji: '💗' },
  { id: 'heartbeat', label: 'Heartbeat', emoji: '❤️' },
  { id: 'breathe', label: 'Breathe', emoji: '🫁' },
  { id: 'float', label: 'Float', emoji: '🎈' },
  { id: 'bounce', label: 'Bounce', emoji: '🏀' },
  { id: 'swing', label: 'Swing', emoji: '🔔' },
  { id: 'spin', label: 'Spin', emoji: '🔄' },
  { id: 'orbit', label: 'Orbit', emoji: '🪐' },
  { id: 'shake', label: 'Shake', emoji: '🫨' },
  { id: 'jelly', label: 'Jelly', emoji: '🍮' },
  { id: 'blink', label: 'Blink', emoji: '👁️' },
];

/** Ambient looping motion with zero keyframes — layered on top of everything else. */
export function LoopBehaviorSection() {
  const { selectedLayer, updateLayer } = useMotion();
  if (!selectedLayer || selectedLayer.type === 'audio') return null;
  const cur = selectedLayer.loopBehavior ?? 'none';

  return (
    <InspectorSection
      id="loop-behaviors"
      title="Loop Behaviors"
      icon={Repeat}
      accent="cyan"
      badge={
        cur !== 'none' ? (
          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-400/15 text-cyan-300 font-mono">{cur}</span>
        ) : null
      }
    >
      <div className="grid grid-cols-4 gap-1">
        {LOOPS.map((l) => {
          const active = cur === l.id;
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => updateLayer(selectedLayer.id, { loopBehavior: l.id })}
              className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md border transition cursor-pointer ${
                active
                  ? 'bg-cyan-400/15 border-cyan-400/60 text-white'
                  : 'bg-[#121216] border-[#24242c] text-zinc-400 hover:text-white hover:border-[#383844]'
              }`}
            >
              <span className="text-sm leading-none">{l.emoji}</span>
              <span className="text-[9.5px] font-medium">{l.label}</span>
            </button>
          );
        })}
      </div>
      {cur !== 'none' && (
        <>
          <SliderRow
            label="Speed"
            value={selectedLayer.loopSpeed ?? 1}
            min={0.1}
            max={6}
            step={0.05}
            unit="/s"
            hint="Cycles per second"
            onChange={(v) => updateLayer(selectedLayer.id, { loopSpeed: v })}
          />
          <SliderRow
            label={cur === 'spin' ? 'Direction (± = CW/CCW)' : 'Strength'}
            value={selectedLayer.loopAmount ?? 100}
            min={cur === 'spin' ? -100 : 0}
            max={300}
            step={5}
            unit="%"
            onChange={(v) => updateLayer(selectedLayer.id, { loopAmount: v })}
          />
        </>
      )}
    </InspectorSection>
  );
}

const PROP_LABELS: Record<string, string> = {
  x: 'Position X',
  y: 'Position Y',
  scaleX: 'Scale X',
  scaleY: 'Scale Y',
  rotation: 'Rotation',
  opacity: 'Opacity',
};

/** Edit the easing / time / value of the keyframe currently selected in the timeline. */
export function SelectedKeyframeSection() {
  const { selectedLayer, selectedKeyframe, setKeyframeEasing, moveKeyframeTime, updateLayer, duration } = useMotion();
  if (!selectedLayer || !selectedKeyframe || selectedKeyframe.layerId !== selectedLayer.id) return null;
  const list = selectedLayer.keyframes?.[selectedKeyframe.prop] || [];
  const kf = list[selectedKeyframe.index];
  if (!kf) return null;
  const isLast = selectedKeyframe.index === list.length - 1;

  return (
    <InspectorSection id="selected-keyframe" title="Selected Keyframe" icon={Diamond} accent="violet">
      <div className="text-[11px] text-zinc-400">
        <span className="text-violet-300 font-semibold">{PROP_LABELS[selectedKeyframe.prop] ?? selectedKeyframe.prop}</span>{' '}
        · key {selectedKeyframe.index + 1} of {list.length}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-zinc-400">
          Time (s)
          <input
            type="number"
            step={0.05}
            min={0}
            max={duration}
            value={kf.time}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v)) moveKeyframeTime(selectedLayer.id, selectedKeyframe.prop, selectedKeyframe.index, Math.max(0, Math.min(duration, v)));
            }}
            className="mfx-input w-full mt-1 font-mono"
          />
        </label>
        <label className="text-[11px] text-zinc-400">
          Value
          <input
            type="number"
            step={selectedKeyframe.prop.startsWith('scale') || selectedKeyframe.prop === 'opacity' ? 0.05 : 1}
            value={Math.round(kf.value * 1000) / 1000}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isFinite(v)) return;
              const next = [...list];
              next[selectedKeyframe.index] = { ...kf, value: v };
              updateLayer(selectedLayer.id, { keyframes: { ...selectedLayer.keyframes, [selectedKeyframe.prop]: next } });
            }}
            className="mfx-input w-full mt-1 font-mono"
          />
        </label>
      </div>
      <SelectRow<string>
        label={isLast ? 'Easing (last key)' : 'Easing → next key'}
        value={kf.easing ?? ''}
        options={[{ value: '', label: 'Layer default curve' }, ...EASING_OPTIONS.map((o) => ({ value: o.value as string, label: o.label }))]}
        onChange={(v) =>
          setKeyframeEasing(selectedLayer.id, selectedKeyframe.prop, selectedKeyframe.index, (v || undefined) as EasingType | undefined)
        }
      />
    </InspectorSection>
  );
}
