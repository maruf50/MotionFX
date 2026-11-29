'use client';

import React from 'react';
import { Sparkles, Maximize2, MoveRight, Activity, Shuffle } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { EasingType, Layer } from '@/types/motion';
import { EASING_OPTIONS } from '@/modules/easing/easings';
import { InspectorSection, SliderRow, ToggleRow, Segmented, SelectRow, SubLabel } from './ui';

type InOutMode = 'both' | 'in' | 'out';

function modeOf(inOnly?: boolean, outOnly?: boolean): InOutMode {
  if (inOnly) return 'in';
  if (outOnly) return 'out';
  return 'both';
}

const MODE_OPTIONS: { value: InOutMode; label: string }[] = [
  { value: 'both', label: 'In & Out' },
  { value: 'in', label: 'In only' },
  { value: 'out', label: 'Out only' },
];

/**
 * Top-level transitions (Fade / Scale / Slide) and procedural Wiggle motion.
 * These modulate the layer on top of its keyframes without modifying them.
 */
export function MotionBehaviorsSection() {
  const { selectedLayer, updateLayer } = useMotion();
  if (!selectedLayer || selectedLayer.type === 'audio') return null;
  const L = selectedLayer;
  const set = (u: Partial<Layer>) => updateLayer(L.id, u);

  const activeCount = [L.fadeInOut, L.scaleInOut, L.slideInOut, L.wiggleEnabled].filter(Boolean).length;

  return (
    <InspectorSection
      id="motion-behaviors"
      title="Transitions & Behaviors"
      icon={Activity}
      accent="amber"
      badge={
        activeCount > 0 ? (
          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 font-mono">
            {activeCount} on
          </span>
        ) : null
      }
    >
      {/* Fade */}
      <div className="mfx-subcard space-y-2">
        <ToggleRow icon={Sparkles} label="Fade In / Out" checked={Boolean(L.fadeInOut)} onChange={(v) => set({ fadeInOut: v, fadeDuration: L.fadeDuration ?? 0.5 })} />
        {L.fadeInOut && (
          <>
            <Segmented
              value={modeOf(L.fadeInOnly, L.fadeOutOnly)}
              options={MODE_OPTIONS}
              onChange={(m) => set({ fadeInOnly: m === 'in', fadeOutOnly: m === 'out' })}
            />
            <SliderRow label="Duration" value={L.fadeDuration ?? 0.5} min={0.05} max={3} step={0.05} unit="s" onChange={(v) => set({ fadeDuration: v })} />
          </>
        )}
      </div>

      {/* Scale */}
      <div className="mfx-subcard space-y-2">
        <ToggleRow icon={Maximize2} label="Scale In / Out" checked={Boolean(L.scaleInOut)} onChange={(v) => set({ scaleInOut: v, scaleDuration: L.scaleDuration ?? 0.5 })} />
        {L.scaleInOut && (
          <>
            <Segmented
              value={modeOf(L.scaleInOnly, L.scaleOutOnly)}
              options={MODE_OPTIONS}
              onChange={(m) => set({ scaleInOnly: m === 'in', scaleOutOnly: m === 'out' })}
            />
            <SliderRow label="Duration" value={L.scaleDuration ?? 0.5} min={0.05} max={3} step={0.05} unit="s" onChange={(v) => set({ scaleDuration: v })} />
            <SliderRow
              label="Start Scale"
              value={(L.scaleStartValue ?? 0) * 100}
              min={0}
              max={200}
              step={5}
              unit="%"
              hint="Scale the layer starts from (0% = pop from nothing, 150% = shrink into place)"
              onChange={(v) => set({ scaleStartValue: v / 100 })}
            />
          </>
        )}
      </div>

      {/* Slide */}
      <div className="mfx-subcard space-y-2">
        <ToggleRow icon={MoveRight} label="Slide In / Out" checked={Boolean(L.slideInOut)} onChange={(v) => set({ slideInOut: v })} />
        {L.slideInOut && (
          <>
            <Segmented
              value={modeOf(L.slideInOnly, L.slideOutOnly)}
              options={MODE_OPTIONS}
              onChange={(m) => set({ slideInOnly: m === 'in', slideOutOnly: m === 'out' })}
            />
            <Segmented
              label="Direction of travel"
              value={L.slideDirection ?? 'up'}
              options={[
                { value: 'up', label: '↑ Up' },
                { value: 'down', label: '↓ Down' },
                { value: 'left', label: '← Left' },
                { value: 'right', label: '→ Right' },
              ]}
              onChange={(d) => set({ slideDirection: d })}
            />
            <SliderRow label="Distance" value={L.slideDistance ?? 120} min={10} max={800} step={5} unit="px" onChange={(v) => set({ slideDistance: v })} />
            <SliderRow label="Duration" value={L.slideDuration ?? 0.5} min={0.05} max={3} step={0.05} unit="s" onChange={(v) => set({ slideDuration: v })} />
          </>
        )}
      </div>

      {(L.fadeInOut || L.scaleInOut || L.slideInOut) && (
        <SelectRow<string>
          label="Transition Easing"
          value={L.fadeEasing ?? ''}
          options={[{ value: '', label: 'Same as layer curve' }, ...EASING_OPTIONS.map((o) => ({ value: o.value as string, label: o.label }))]}
          onChange={(v) => set({ fadeEasing: (v || undefined) as EasingType | undefined })}
        />
      )}

      {/* Wiggle */}
      <SubLabel>Procedural Motion</SubLabel>
      <div className="mfx-subcard space-y-2">
        <ToggleRow
          icon={Shuffle}
          label="Wiggle (organic jitter)"
          checked={Boolean(L.wiggleEnabled)}
          hint="Adds smooth random hand-held motion on top of keyframes"
          onChange={(v) => set({ wiggleEnabled: v, wiggleAmount: L.wiggleAmount ?? 12, wiggleFrequency: L.wiggleFrequency ?? 2 })}
        />
        {L.wiggleEnabled && (
          <>
            <SliderRow label="Frequency" value={L.wiggleFrequency ?? 2} min={0.1} max={12} step={0.1} unit="/s" onChange={(v) => set({ wiggleFrequency: v })} />
            <SliderRow label="Position" value={L.wiggleAmount ?? 12} min={0} max={200} step={1} unit="px" onChange={(v) => set({ wiggleAmount: v })} />
            <SliderRow label="Rotation" value={L.wiggleRotation ?? 0} min={0} max={90} step={0.5} unit="°" onChange={(v) => set({ wiggleRotation: v })} />
            <SliderRow label="Scale" value={L.wiggleScale ?? 0} min={0} max={50} step={1} unit="%" onChange={(v) => set({ wiggleScale: v })} />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-400">Random seed</span>
              <button
                type="button"
                onClick={() => set({ wiggleSeed: Math.round(Math.random() * 1000) / 10 })}
                className="mfx-btn text-[10px] flex items-center gap-1"
              >
                <Shuffle className="w-3 h-3" /> Re-roll
              </button>
            </div>
          </>
        )}
      </div>
    </InspectorSection>
  );
}
