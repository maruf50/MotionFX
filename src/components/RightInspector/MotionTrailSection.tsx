'use client';

import React from 'react';
import { Copy } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { InspectorSection, SliderRow, ToggleRow } from './ui';

/** Echo / motion trail: fading copies of the layer from a few moments earlier. */
export function MotionTrailSection() {
  const { selectedLayer, updateLayer } = useMotion();
  if (!selectedLayer || selectedLayer.type === 'audio') return null;
  const L = selectedLayer;

  return (
    <InspectorSection id="motion-trail" title="Motion Trail / Echo" icon={Copy} accent="orange">
      <ToggleRow
        label="Enable motion trail"
        checked={Boolean(L.echoEnabled)}
        hint="Leaves ghost copies behind moving layers — great for speed lines & kinetic type"
        onChange={(v) => updateLayer(L.id, { echoEnabled: v })}
      />
      {L.echoEnabled && (
        <>
          <SliderRow label="Echo Copies" value={L.echoCount ?? 4} min={1} max={12} onChange={(v) => updateLayer(L.id, { echoCount: Math.round(v) })} />
          <SliderRow label="Time Gap" value={L.echoDelay ?? 0.06} min={0.01} max={0.4} step={0.01} unit="s" onChange={(v) => updateLayer(L.id, { echoDelay: v })} />
          <SliderRow
            label="Opacity Falloff"
            value={(L.echoFalloff ?? 0.6) * 100}
            min={20}
            max={95}
            unit="%"
            hint="How visible each successive echo is"
            onChange={(v) => updateLayer(L.id, { echoFalloff: v / 100 })}
          />
          <div className="text-[10px] text-zinc-500">Tip: trails only show while the layer is moving or animating.</div>
        </>
      )}
    </InspectorSection>
  );
}
