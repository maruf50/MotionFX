'use client';

import React from 'react';
import { Palette } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { BlendMode } from '@/types/motion';
import { InspectorSection, SelectRow } from './ui';

export const BLEND_MODE_OPTIONS: { value: BlendMode; label: string }[] = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'lighter', label: 'Add (Linear Dodge)' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

export const LABEL_COLORS = ['#a78bfa', '#38bdf8', '#34d399', '#fbbf24', '#fb923c', '#f472b6', '#fb7185', '#94a3b8'];

/** Universal layer appearance: blend mode & organisational colour label. */
export function AppearanceSection() {
  const { selectedLayer, updateLayer } = useMotion();
  if (!selectedLayer || selectedLayer.type === 'audio') return null;

  return (
    <InspectorSection id="appearance" title="Appearance" icon={Palette} accent="sky">
      <SelectRow<BlendMode>
        label="Blend Mode"
        value={selectedLayer.blendMode ?? 'source-over'}
        options={BLEND_MODE_OPTIONS}
        onChange={(v) => updateLayer(selectedLayer.id, { blendMode: v })}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-400">Label Color</span>
        <div className="flex items-center gap-1">
          {LABEL_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() =>
                updateLayer(selectedLayer.id, { labelColor: selectedLayer.labelColor === c ? undefined : c })
              }
              className={`w-4 h-4 rounded-full cursor-pointer transition hover:scale-110 ${
                selectedLayer.labelColor === c ? 'ring-2 ring-white ring-offset-1 ring-offset-[#17171b]' : ''
              }`}
              style={{ background: c }}
              title={selectedLayer.labelColor === c ? 'Clear label' : 'Set label color'}
            />
          ))}
        </div>
      </div>
    </InspectorSection>
  );
}
