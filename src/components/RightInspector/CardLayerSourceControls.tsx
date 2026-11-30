'use client';

import React, { useMemo, useState } from 'react';
import { Layers3, Eye, EyeOff, Check } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { CardItem, Layer } from '@/types/motion';
import { uid } from '@/modules/keyframes/evaluator';
import { SliderRow, Segmented, SubLabel } from './ui';

/** Layers a card can display (no audio, groups, or the card itself) */
function useEmbeddableLayers(cardId: string): Layer[] {
  const { layers } = useMotion();
  return useMemo(
    () => layers.filter((l) => l.id !== cardId && l.type !== 'audio'),
    [layers, cardId]
  );
}

/** Per-card picker: show another scene layer inside the selected card. */
export function CardSourcePicker({
  card,
  cardLayer,
  onChange,
}: {
  card: CardItem;
  cardLayer: Layer;
  onChange: (u: Partial<CardItem>) => void;
}) {
  const { layers, updateLayer } = useMotion();
  const options = useEmbeddableLayers(cardLayer.id);
  const src = card.sourceLayerId ? layers.find((l) => l.id === card.sourceLayerId) : undefined;

  return (
    <div className="mfx-subcard space-y-2" style={{ ['--accent' as string]: '#38bdf8' } as React.CSSProperties}>
      <SubLabel>Scene layer inside this card</SubLabel>
      <select
        value={card.sourceLayerId || ''}
        onChange={(e) => onChange({ sourceLayerId: e.target.value || undefined })}
        className="mfx-input w-full cursor-pointer"
      >
        <option value="">— None (plain card) —</option>
        {options.map((l) => (
          <option key={l.id} value={l.id}>
            {l.type === 'group' ? '▤ ' : ''}
            {l.name}
            {l.visible ? '' : ' (hidden)'}
          </option>
        ))}
      </select>
      {card.sourceLayerId && !src && <div className="text-[10px] text-amber-300">That layer no longer exists.</div>}
      {src && (
        <>
          <Segmented<'contain' | 'cover' | 'none'>
            label="Fit"
            value={card.sourceFit || 'contain'}
            options={[
              { value: 'contain', label: 'Fit' },
              { value: 'cover', label: 'Fill' },
              { value: 'none', label: 'Original' },
            ]}
            onChange={(v) => onChange({ sourceFit: v })}
          />
          <SliderRow label="Zoom" value={(card.sourceScale ?? 1) * 100} min={20} max={400} step={5} unit="%" onChange={(v) => onChange({ sourceScale: v / 100 })} />
          <div className="grid grid-cols-2 gap-2">
            <SliderRow label="Offset X" value={card.sourceOffsetX ?? 0} min={-300} max={300} unit="px" onChange={(v) => onChange({ sourceOffsetX: v })} />
            <SliderRow label="Offset Y" value={card.sourceOffsetY ?? 0} min={-300} max={300} unit="px" onChange={(v) => onChange({ sourceOffsetY: v })} />
          </div>
          <button
            type="button"
            onClick={() => updateLayer(src.id, { visible: !src.visible })}
            className="mfx-btn text-[10px] w-full flex items-center justify-center gap-1.5"
            title="The card always shows the layer; this only affects the original on the canvas"
          >
            {src.visible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            {src.visible ? 'Hide original on canvas' : 'Show original on canvas'}
          </button>
        </>
      )}
    </div>
  );
}

/** Bulk action: build one card per chosen scene layer, in order. */
export function FillCardsFromLayers({ cardLayer }: { cardLayer: Layer }) {
  const { updateLayer, layers } = useMotion();
  const options = useEmbeddableLayers(cardLayer.id);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [hideOriginals, setHideOriginals] = useState(true);

  const apply = () => {
    if (picked.length === 0) return;
    const base = cardLayer.cardItems ?? [];
    const proto: Partial<CardItem> = base[0] ?? {};
    const items: CardItem[] = picked.map((id) => {
      const l = layers.find((x) => x.id === id);
      return {
        ...proto,
        id: uid('card_item'),
        title: l?.name ?? 'Card',
        sourceLayerId: id,
        sourceFit: 'contain',
        imageSrc: undefined,
      };
    });
    updateLayer(cardLayer.id, { cardItems: items, cardCount: items.length });
    if (hideOriginals) picked.forEach((id) => updateLayer(id, { visible: false }, true));
    setOpen(false);
    setPicked([]);
  };

  return (
    <div className="space-y-2" style={{ ['--accent' as string]: '#38bdf8' } as React.CSSProperties}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="mfx-btn-accent text-[10px] w-full flex items-center justify-center gap-1.5 py-1">
        <Layers3 className="w-3 h-3" /> Fill cards from scene layers…
      </button>
      {open && (
        <div className="mfx-subcard space-y-1.5">
          <div className="text-[10px] text-zinc-500">Pick layers in the order they should appear (card 1, 2, 3…).</div>
          <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5">
            {options.length === 0 && <div className="text-[10px] text-zinc-500 italic">No other layers in the scene.</div>}
            {options.map((l) => {
              const order = picked.indexOf(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setPicked((p) => (p.includes(l.id) ? p.filter((x) => x !== l.id) : [...p, l.id]))}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left text-[11px] cursor-pointer border ${
                    order >= 0 ? 'bg-sky-400/10 border-sky-400/50 text-white' : 'border-transparent text-zinc-400 hover:bg-white/5'
                  }`}
                >
                  <span className="truncate">{l.name}</span>
                  {order >= 0 ? (
                    <span className="text-[9px] font-mono px-1 rounded bg-sky-400 text-[#0b0b0e] font-bold">{order + 1}</span>
                  ) : (
                    <span className="text-[9px] text-zinc-600 uppercase">{l.type === 'shape' ? l.shapeType : l.type}</span>
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setHideOriginals((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer"
          >
            <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${hideOriginals ? 'bg-sky-400 border-sky-400' : 'border-zinc-600'}`}>
              {hideOriginals && <Check className="w-2.5 h-2.5 text-[#0b0b0e]" />}
            </span>
            Hide the original layers on the canvas
          </button>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={apply}
            className="mfx-btn-accent text-[10px] w-full py-1 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Create {picked.length || ''} card{picked.length === 1 ? '' : 's'}
          </button>
        </div>
      )}
    </div>
  );
}
