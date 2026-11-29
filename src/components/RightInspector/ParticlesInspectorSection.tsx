'use client';

import React from 'react';
import { PartyPopper, Plus, X, Shuffle } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { Layer, ParticleMode, ParticleShape } from '@/types/motion';
import { InspectorSection, SliderRow, ToggleRow, Segmented, SubLabel } from './ui';

export const PARTICLE_MODES: { id: ParticleMode; label: string; emoji: string; preset: Partial<Layer> }[] = [
  { id: 'confetti', label: 'Confetti', emoji: '🎊', preset: { particleShape: 'mixed', particleGravity: 1, particleSpread: 70, particleCount: 90, particleSize: 9 } },
  { id: 'burst', label: 'Burst', emoji: '💥', preset: { particleShape: 'circle', particleGravity: 0.3, particleSpread: 360, particleCount: 60, particleSize: 7, particleLifetime: 1.4 } },
  { id: 'fireworks', label: 'Fireworks', emoji: '🎆', preset: { particleShape: 'circle', particleGravity: 0.6, particleSpread: 360, particleCount: 70, particleSize: 5, particleLifetime: 1.6, particleInterval: 1.2, particleColors: ['#fbbf24', '#f472b6', '#38bdf8', '#a3e635'] } },
  { id: 'snow', label: 'Snow', emoji: '❄️', preset: { particleShape: 'circle', particleCount: 120, particleSize: 5, particleLifetime: 5, particleColors: ['#ffffff', '#e0f2fe'] } },
  { id: 'rain', label: 'Rain', emoji: '🌧️', preset: { particleShape: 'streak', particleCount: 140, particleSize: 3, particleLifetime: 0.9, particleColors: ['#93c5fd', '#bfdbfe'] } },
  { id: 'bubbles', label: 'Bubbles', emoji: '🫧', preset: { particleShape: 'circle', particleCount: 40, particleSize: 16, particleLifetime: 4, particleColors: ['#7dd3fc', '#c4b5fd'] } },
  { id: 'sparkle', label: 'Sparkle', emoji: '✨', preset: { particleShape: 'star', particleCount: 40, particleSize: 12, particleLifetime: 1.6, particleColors: ['#fde68a', '#ffffff', '#f0abfc'] } },
  { id: 'fireflies', label: 'Fireflies', emoji: '🪲', preset: { particleShape: 'circle', particleCount: 35, particleSize: 5, particleLifetime: 4, particleColors: ['#fde047', '#bef264'] } },
  { id: 'starfield', label: 'Warp', emoji: '🌌', preset: { particleShape: 'streak', particleCount: 160, particleSize: 3, particleLifetime: 1.8, particleColors: ['#ffffff', '#a5b4fc'] } },
  { id: 'smoke', label: 'Smoke', emoji: '💨', preset: { particleShape: 'circle', particleCount: 30, particleSize: 26, particleLifetime: 4, particleColors: ['rgba(203,213,225,0.5)', 'rgba(148,163,184,0.4)'] } },
];

const SHAPES: { value: ParticleShape; label: string }[] = [
  { value: 'mixed', label: 'Mix' },
  { value: 'circle', label: '●' },
  { value: 'square', label: '■' },
  { value: 'star', label: '★' },
  { value: 'heart', label: '♥' },
  { value: 'streak', label: '⁄' },
];

const PALETTES: string[][] = [
  ['#a78bfa', '#f472b6', '#38bdf8', '#fbbf24', '#34d399'],
  ['#fbbf24', '#f97316', '#ef4444'],
  ['#ffffff', '#e0f2fe', '#bae6fd'],
  ['#22d3ee', '#818cf8', '#e879f9'],
  ['#fde047', '#bef264', '#4ade80'],
  ['#f9a8d4', '#fda4af', '#fecdd3'],
];

export function ParticlesInspectorSection() {
  const { selectedLayer, updateLayer } = useMotion();
  if (!selectedLayer || selectedLayer.shapeType !== 'particles') return null;
  const L = selectedLayer;
  const set = (u: Partial<Layer>) => updateLayer(L.id, u);
  const colors = L.particleColors ?? PALETTES[0];
  const mode = L.particleMode ?? 'confetti';
  const isBurst = mode === 'confetti' || mode === 'burst' || mode === 'fireworks';

  return (
    <InspectorSection id="particles" title="Particle System" icon={PartyPopper} accent="pink">
      <div className="grid grid-cols-5 gap-1">
        {PARTICLE_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.label}
            onClick={() => set({ particleMode: m.id, ...m.preset })}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md border transition cursor-pointer ${
              mode === m.id
                ? 'bg-pink-400/15 border-pink-400/60 text-white'
                : 'bg-[#121216] border-[#24242c] text-zinc-400 hover:text-white hover:border-[#383844]'
            }`}
          >
            <span className="text-sm leading-none">{m.emoji}</span>
            <span className="text-[8.5px] font-medium truncate max-w-full px-0.5">{m.label}</span>
          </button>
        ))}
      </div>

      <Segmented<ParticleShape> label="Particle Shape" value={L.particleShape ?? 'mixed'} options={SHAPES} onChange={(v) => set({ particleShape: v })} />

      <SubLabel>Colors</SubLabel>
      <div className="flex flex-wrap items-center gap-1.5">
        {colors.map((c, i) => (
          <span key={i} className="relative group">
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff'}
              onChange={(e) => {
                const next = [...colors];
                next[i] = e.target.value;
                set({ particleColors: next });
              }}
              className="w-6 h-6 rounded-full border border-[#33333d] cursor-pointer bg-transparent p-0"
              style={{ background: c }}
            />
            {colors.length > 1 && (
              <button
                type="button"
                onClick={() => set({ particleColors: colors.filter((_, j) => j !== i) })}
                className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-zinc-800 text-zinc-300 hidden group-hover:flex items-center justify-center cursor-pointer"
              >
                <X className="w-2 h-2" />
              </button>
            )}
          </span>
        ))}
        {colors.length < 8 && (
          <button
            type="button"
            onClick={() => set({ particleColors: [...colors, '#ffffff'] })}
            className="w-6 h-6 rounded-full border border-dashed border-[#44444f] text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
      </div>
      <div className="flex gap-1">
        {PALETTES.map((pal, i) => (
          <button
            key={i}
            type="button"
            onClick={() => set({ particleColors: pal })}
            className="flex-1 h-3 rounded-full overflow-hidden flex cursor-pointer border border-white/5 hover:border-white/30"
            title="Apply palette"
          >
            {pal.map((c) => (
              <span key={c} className="flex-1" style={{ background: c }} />
            ))}
          </button>
        ))}
      </div>

      <SubLabel>Emission</SubLabel>
      <SliderRow label="Count" value={L.particleCount ?? 80} min={5} max={400} onChange={(v) => set({ particleCount: Math.round(v) })} />
      <SliderRow label="Size" value={L.particleSize ?? 8} min={1} max={60} step={0.5} unit="px" onChange={(v) => set({ particleSize: v })} />
      <SliderRow label="Size Variety" value={(L.particleSizeVariance ?? 0.5) * 100} min={0} max={100} unit="%" onChange={(v) => set({ particleSizeVariance: v / 100 })} />
      <SliderRow label="Speed" value={L.particleSpeed ?? 1} min={0.1} max={5} step={0.05} unit="×" onChange={(v) => set({ particleSpeed: v })} />
      <SliderRow label="Lifetime" value={L.particleLifetime ?? 2.4} min={0.3} max={8} step={0.1} unit="s" onChange={(v) => set({ particleLifetime: v })} />
      {isBurst && (
        <>
          <SliderRow label="Gravity" value={L.particleGravity ?? 1} min={-2} max={3} step={0.05} onChange={(v) => set({ particleGravity: v })} />
          <SliderRow label="Spread" value={L.particleSpread ?? 70} min={10} max={360} unit="°" onChange={(v) => set({ particleSpread: v })} />
          <ToggleRow label="Repeat bursts" checked={L.particleLoop !== false} onChange={(v) => set({ particleLoop: v })} />
          {L.particleLoop !== false && (
            <SliderRow label="Burst Every" value={L.particleInterval ?? 2.5} min={0.3} max={8} step={0.1} unit="s" onChange={(v) => set({ particleInterval: v })} />
          )}
        </>
      )}

      <SubLabel>Look</SubLabel>
      <ToggleRow label="Spin particles" checked={L.particleSpin !== false} onChange={(v) => set({ particleSpin: v })} />
      <ToggleRow label="Fade out over life" checked={L.particleFade !== false} onChange={(v) => set({ particleFade: v })} />
      <ToggleRow label="Additive glow" checked={Boolean(L.particleGlow)} onChange={(v) => set({ particleGlow: v })} />
      <ToggleRow label="Show emitter area" checked={Boolean(L.particleShowArea)} onChange={(v) => set({ particleShowArea: v })} />
      <div className="grid grid-cols-2 gap-2">
        <SliderRow label="Area W" value={L.width} min={40} max={2400} unit="px" onChange={(v) => set({ width: Math.round(v) })} />
        <SliderRow label="Area H" value={L.height} min={40} max={2400} unit="px" onChange={(v) => set({ height: Math.round(v) })} />
      </div>
      <button
        type="button"
        onClick={() => set({ particleSeed: Math.round(Math.random() * 1000) })}
        className="mfx-btn text-[10px] flex items-center gap-1"
      >
        <Shuffle className="w-3 h-3" /> Randomize pattern
      </button>
    </InspectorSection>
  );
}
