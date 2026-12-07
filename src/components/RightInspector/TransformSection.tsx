'use client';

import React from 'react';
import { Diamond } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { EasingType } from '@/types/motion';
import { EASING_OPTIONS } from '@/modules/easing/easings';

/**
 * Keyframe tools for the transform. The values themselves (position, scale, rotation,
 * opacity) live at the top of the Inspector in TransformQuickSection, visible on every tab.
 */
export function TransformSection() {
  const { selectedLayer, keyAllTransformProps, updateLayer } = useMotion();

  if (!selectedLayer) return null;

  return (
    <div className="mfx-panel p-2.5 rounded-lg space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
          <Diamond className="w-3 h-3 text-zinc-500" />
          Transform keyframes
        </span>

        <button
          onClick={() => keyAllTransformProps(selectedLayer.id)}
          className="text-[10px] px-2 py-0.5 rounded bg-[#1c1c20] hover:bg-[#25252b] text-zinc-200 border border-[#2c2c34] transition cursor-pointer"
          title="Add keyframes for position, scale, rotation and opacity at the playhead"
        >
          Key all at playhead
        </button>
      </div>
      <p className="text-[10.5px] leading-snug text-zinc-500">
        Edit position, scale, rotation and opacity at the top of the Inspector. Click a diamond there to key one property.
      </p>

      <div>
        <label className="text-[11px] text-zinc-400 block mb-1">Interpolation curve</label>
        <select
          value={selectedLayer.easing}
          onChange={(e) => updateLayer(selectedLayer.id, { easing: e.target.value as EasingType })}
          className="w-full bg-[#121214] border border-[#2c2c32] focus:border-accent-500 rounded px-2 py-1 text-xs font-sans text-white outline-none cursor-pointer"
        >
          {EASING_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
