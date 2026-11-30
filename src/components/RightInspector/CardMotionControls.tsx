'use client';

import React from 'react';
import { Sparkles, Diamond, ListOrdered } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { CardAnimType, Keyframe, Layer } from '@/types/motion';
import { getInterpolatedValue, hasKeyframeAtTime } from '@/modules/keyframes/evaluator';
import { SliderRow, ToggleRow, SubLabel } from './ui';

export const CARD_PRESET_GROUPS: { title: string; items: { id: CardAnimType; label: string; desc: string; icon: string }[] }[] = [
  {
    title: 'Scroll (focus driven)',
    items: [
      { id: 'scrollHorizontal', label: 'Scroll →', desc: 'Horizontal list; the focused card is sharp, neighbours fade', icon: '⇆' },
      { id: 'scrollVertical', label: 'Scroll ↓', desc: 'Vertical list; the focused card is sharp, neighbours fade', icon: '⇅' },
      { id: 'coverflow', label: 'Coverflow', desc: 'Perspective carousel with tilted side cards', icon: '◫' },
    ],
  },
  {
    title: 'Deck',
    items: [
      { id: 'stack', label: 'Depth Stack', desc: 'Pile settles into a neat depth stack', icon: '▤' },
      { id: 'swipe', label: 'Swipe', desc: 'Top card swipes away, the next steps up (loops)', icon: '↗' },
      { id: 'queue', label: 'Queue', desc: 'Front card drops out, the deck advances (loops)', icon: '⇣' },
      { id: 'stackShift', label: 'Stack Shift', desc: 'Top card lifts and tucks to the back (loops)', icon: '↻' },
      { id: 'shuffle', label: 'Shuffle', desc: 'Split the deck and riffle it back together', icon: '⇋' },
      { id: 'float', label: 'Float', desc: 'Stacked deck bobbing gently (loops forever)', icon: '≈' },
    ],
  },
  {
    title: 'Spread & Reveal',
    items: [
      { id: 'stackSpread', label: 'Spread', desc: 'Pile opens into a gently arched row', icon: '⌒' },
      { id: 'fan', label: 'Fan', desc: 'Hand of cards fanning around a pivot', icon: '✋' },
      { id: 'linearArray', label: 'Row', desc: 'Row builds out from the centre', icon: '▭' },
      { id: 'cascade', label: 'Cascade', desc: 'Diagonal staircase reveal', icon: '⟋' },
      { id: 'grid', label: 'Grid Pop', desc: 'Cards spring into a grid', icon: '▦' },
      { id: 'dealOut', label: 'Deal Out', desc: 'Dealt from the deck into a grid, spinning', icon: '🂠' },
    ],
  },
  {
    title: 'Showcase',
    items: [
      { id: 'flip', label: 'Flip', desc: 'Cards flip from back to front one by one', icon: '⇄' },
      { id: 'circularArray', label: '3D Carousel', desc: 'Rotating ring with depth', icon: '◎' },
      { id: 'fallingStack', label: 'Drop In', desc: 'Cards fall and bounce into a stack', icon: '⇩' },
    ],
  },
];

const SCROLL_TYPES = new Set<CardAnimType>(['scrollHorizontal', 'scrollVertical', 'coverflow']);

export function CardMotionControls() {
  const { selectedLayer, updateLayer, setAnimPropValue, toggleKeyframe, addStartAndEndKeyframes, currentTime, isAutoKeyframe, duration: compDuration } =
    useMotion();
  if (!selectedLayer || selectedLayer.shapeType !== 'card') return null;
  const L = selectedLayer;
  const set = (u: Partial<Layer>) => updateLayer(L.id, u);
  const animType: CardAnimType = L.cardAnimType || 'stackSpread';
  const isScroll = SCROLL_TYPES.has(animType);
  const count = L.cardItems && L.cardItems.length > 0 ? L.cardItems.length : L.cardCount ?? 3;

  // ---- progress (non-scroll presets)
  const progKeyed = (L.keyframes?.cardProgress?.length ?? 0) > 0;
  const progress = progKeyed ? getInterpolatedValue(L, 'cardProgress', currentTime) : L.cardProgress ?? 100;
  const setProgress = (v: number) => {
    if (progKeyed || isAutoKeyframe) setAnimPropValue(L.id, 'cardProgress', v);
    else set({ cardProgress: v });
  };

  // ---- focus (scroll presets)
  const focusKeyed = (L.keyframes?.cardFocus?.length ?? 0) > 0;
  const focus = focusKeyed ? getInterpolatedValue(L, 'cardFocus', currentTime) : L.cardFocus ?? 1;
  const setFocus = (v: number) => {
    if (focusKeyed || isAutoKeyframe) setAnimPropValue(L.id, 'cardFocus', v);
    else set({ cardFocus: v });
  };

  /** Writes a keyframed tour: holds on each card, then glides to the next. */
  const buildScrollTour = () => {
    const hold = 0.6;
    const move = 0.55;
    const start = Math.max(0, Math.min(currentTime, compDuration - 0.2));
    const kfs: Keyframe[] = [];
    let t = start;
    for (let c = 1; c <= count; c++) {
      if (t > compDuration) break;
      kfs.push({ time: Math.round(t * 100) / 100, value: c, easing: 'easeInOutCubic' });
      t += hold;
      if (c < count && t <= compDuration) {
        kfs.push({ time: Math.round(t * 100) / 100, value: c, easing: 'easeInOutCubic' });
        t += move;
      }
    }
    set({ cardAutoScroll: false, keyframes: { ...L.keyframes, cardFocus: kfs } });
  };

  return (
    <div className="space-y-3">
      {/* Preset picker */}
      {CARD_PRESET_GROUPS.map((g) => (
        <div key={g.title}>
          <SubLabel>{g.title}</SubLabel>
          <div className="grid grid-cols-3 gap-1 mt-1">
            {g.items.map((a) => (
              <button
                key={a.id}
                type="button"
                title={a.desc}
                onClick={() =>
                  set({
                    cardAnimType: a.id,
                    // Scroll presets look best fully settled; deck presets want a running progress
                    ...(SCROLL_TYPES.has(a.id) && L.cardFocus === undefined ? { cardFocus: 1 } : {}),
                  })
                }
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md border transition cursor-pointer ${
                  animType === a.id
                    ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-white'
                    : 'bg-[#121216] border-[#24242c] text-zinc-400 hover:text-white hover:border-[#383844]'
                }`}
                style={animType === a.id ? { background: 'color-mix(in srgb, var(--accent) 16%, transparent)' } : undefined}
              >
                <span className="text-sm leading-none">{a.icon}</span>
                <span className="text-[9.5px] font-medium">{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {isScroll ? (
        <div className="mfx-subcard space-y-2">
          <div className="flex items-center justify-between">
            <SubLabel>Focus</SubLabel>
            <span className="text-[10px] text-zinc-500">1 = first card · decimals sit between cards</span>
          </div>
          <SliderRow
            label="Focus Card"
            value={focus}
            min={1}
            max={Math.max(1, count)}
            step={0.01}
            decimals={2}
            keyframed={hasKeyframeAtTime(L, 'cardFocus', currentTime)}
            onToggleKeyframe={() => toggleKeyframe(L.id, 'cardFocus')}
            hint="Which card is in focus. Keyframe it to scroll: 1 → 3 glides from the first card to the third."
            onChange={setFocus}
          />
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: Math.min(count, 12) }, (_, k) => k + 1).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setFocus(c)}
                className={`w-6 h-6 rounded text-[10px] font-mono border cursor-pointer transition ${
                  Math.abs(focus - c) < 0.01
                    ? 'bg-[var(--accent)] text-[#0b0b0e] border-transparent font-bold'
                    : 'bg-[#121216] text-zinc-400 border-[#2a2a33] hover:text-white'
                }`}
                title={`Focus card ${c}${focusKeyed || isAutoKeyframe ? ' (records a keyframe)' : ''}`}
              >
                {c}
              </button>
            ))}
          </div>
          <button type="button" onClick={buildScrollTour} className="mfx-btn-accent text-[10px] w-full flex items-center justify-center gap-1.5 py-1">
            <ListOrdered className="w-3 h-3" /> Keyframe a tour through all cards (from playhead)
          </button>
          {focusKeyed && (
            <button
              type="button"
              onClick={() => set({ keyframes: { ...L.keyframes, cardFocus: [] }, cardFocus: Math.round(focus) })}
              className="text-[10px] text-zinc-500 hover:text-zinc-200 cursor-pointer"
            >
              Clear focus keyframes
            </button>
          )}
          {!focusKeyed && (
            <ToggleRow
              label="Auto-scroll over duration (no keyframes)"
              checked={Boolean(L.cardAutoScroll)}
              onChange={(v) => set({ cardAutoScroll: v })}
            />
          )}

          <SubLabel>Neighbours</SubLabel>
          <SliderRow label="Gap" value={L.cardScrollGap ?? 24} min={-120} max={200} unit="px" onChange={(v) => set({ cardScrollGap: v })} />
          <SliderRow
            label="Side Opacity"
            value={(L.cardSideOpacity ?? (animType === 'coverflow' ? 0.7 : 0.45)) * 100}
            min={0}
            max={100}
            unit="%"
            hint="Opacity of the cards right next to the focus. Cards further out fade much faster."
            onChange={(v) => set({ cardSideOpacity: v / 100 })}
          />
          <SliderRow
            label="Side Scale"
            value={(L.cardSideScale ?? (animType === 'coverflow' ? 0.9 : 0.86)) * 100}
            min={30}
            max={100}
            unit="%"
            onChange={(v) => set({ cardSideScale: v / 100 })}
          />
          <SliderRow label="Side Blur" value={L.cardSideBlur ?? 0} min={0} max={12} step={0.5} unit="px" onChange={(v) => set({ cardSideBlur: v })} />
          {animType === 'coverflow' && (
            <SliderRow label="Side Tilt" value={L.cardSideTilt ?? 35} min={0} max={70} unit="°" onChange={(v) => set({ cardSideTilt: v })} />
          )}
          <SliderRow
            label="Visible Each Side"
            value={L.cardVisibleRange ?? 2.5}
            min={0.5}
            max={6}
            step={0.5}
            hint="How many cards stay visible on each side of the focus"
            onChange={(v) => set({ cardVisibleRange: v })}
          />
          <ToggleRow label="Wrap around (endless loop)" checked={Boolean(L.cardWrap)} onChange={(v) => set({ cardWrap: v })} />
        </div>
      ) : (
        <div className="mfx-subcard space-y-2">
          <div className="flex items-center justify-between text-[11px] text-zinc-300">
            <span className="flex items-center gap-1.5 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" /> Animation Progress
              <button
                type="button"
                onClick={() => toggleKeyframe(L.id, 'cardProgress')}
                className={`p-0.5 cursor-pointer ${hasKeyframeAtTime(L, 'cardProgress', currentTime) ? 'text-[var(--accent)]' : 'text-zinc-600 hover:text-zinc-300'}`}
                title="Toggle keyframe at playhead"
              >
                <Diamond className="w-3 h-3" style={hasKeyframeAtTime(L, 'cardProgress', currentTime) ? { fill: 'currentColor' } : undefined} />
              </button>
            </span>
            <button
              type="button"
              onClick={() => addStartAndEndKeyframes(L.id, 'cardProgress', 0, 100, L.cardAnimDuration ?? 2)}
              className="mfx-btn text-[9.5px]"
              title="Add 0% and 100% keyframes"
            >
              0% → 100%
            </button>
          </div>
          <SliderRow label="Progress" value={progress} min={0} max={100} unit="%" onChange={setProgress} />
          {!progKeyed && (
            <div className="text-[10px] text-zinc-500">
              {L.cardProgress !== undefined
                ? 'Holding at this progress. Keyframe it, or clear it to loop over the duration.'
                : 'Looping over the animation duration.'}
            </div>
          )}
          {!progKeyed && L.cardProgress !== undefined && (
            <button type="button" onClick={() => set({ cardProgress: undefined })} className="text-[10px] text-zinc-500 hover:text-zinc-200 cursor-pointer">
              Loop automatically instead
            </button>
          )}
        </div>
      )}
    </div>
  );
}
