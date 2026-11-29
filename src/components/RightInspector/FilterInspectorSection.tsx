'use client';

import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Wand2,
  Waves,
  Contrast,
  Zap,
  Tv,
  Boxes,
  Activity,
  Droplets,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Copy,
  Layers,
  SunMoon,
  Grid3x3,
  Columns2,
  Coffee,
  CircleSlash,
  Rainbow,
  Lightbulb,
  CloudSun,
  Sun,
  MoveDownRight,
  Square,
  LucideIcon,
} from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { LayerFilterItem, LayerFilterType } from '@/types/motion';
import { uid, hasKeyframeAtTime, getInterpolatedValue } from '@/modules/keyframes/evaluator';
import { ColorPickerWithAlpha } from './ColorPickerWithAlpha';
import { InspectorSection, SliderRow, ToggleRow, Segmented } from './ui';

type ParamKey = keyof LayerFilterItem;

type ParamDef =
  | { key: ParamKey; kind: 'range'; label: string; min: number; max: number; step?: number; unit?: string; def: number }
  | { key: ParamKey; kind: 'color'; label: string; def: string }
  | { key: ParamKey; kind: 'bool'; label: string; def: boolean }
  | { key: ParamKey; kind: 'segment'; label: string; def: string; options: { value: string; label: string }[] };

interface FilterMeta {
  type: LayerFilterType;
  label: string;
  Icon: LucideIcon;
  desc: string;
  group: 'Blur & Light' | 'Color' | 'Distort' | 'Stylize';
  color: string;
  params: ParamDef[];
}

export const AVAILABLE_FILTERS: FilterMeta[] = [
  {
    type: 'blur', label: 'Blur', Icon: Droplets, desc: 'Optical defocus & soft blur', group: 'Blur & Light', color: '#38bdf8',
    params: [{ key: 'blurRadius', kind: 'range', label: 'Radius', min: 1, max: 60, unit: 'px', def: 20 }],
  },
  {
    type: 'glow', label: 'Glow', Icon: Sparkles, desc: 'Luminescent aura & bloom', group: 'Blur & Light', color: '#c084fc',
    params: [
      { key: 'glowColor', kind: 'color', label: 'Glow Color', def: '#a855f7' },
      { key: 'glowRadius', kind: 'range', label: 'Radius', min: 5, max: 80, unit: 'px', def: 24 },
      { key: 'glowStrength', kind: 'range', label: 'Bloom Passes', min: 1, max: 3, def: 2 },
    ],
  },
  {
    type: 'dropShadow', label: 'Shadow', Icon: CloudSun, desc: 'Soft drop shadow', group: 'Blur & Light', color: '#94a3b8',
    params: [
      { key: 'shadowColor', kind: 'color', label: 'Shadow Color', def: 'rgba(0,0,0,0.6)' },
      { key: 'shadowOffsetX', kind: 'range', label: 'Offset X', min: -80, max: 80, unit: 'px', def: 8 },
      { key: 'shadowOffsetY', kind: 'range', label: 'Offset Y', min: -80, max: 80, unit: 'px', def: 12 },
      { key: 'shadowBlur', kind: 'range', label: 'Softness', min: 0, max: 60, unit: 'px', def: 18 },
    ],
  },
  {
    type: 'shine', label: 'Shine', Icon: Sun, desc: 'Glossy light sweep', group: 'Blur & Light', color: '#fef08a',
    params: [
      { key: 'shineColor', kind: 'color', label: 'Shine Color', def: 'rgba(255,255,255,0.85)' },
      { key: 'shineWidth', kind: 'range', label: 'Band Width', min: 10, max: 200, unit: 'px', def: 60 },
      { key: 'shineAngle', kind: 'range', label: 'Angle', min: -80, max: 80, unit: '°', def: 20 },
      { key: 'shineInterval', kind: 'range', label: 'Repeat Every', min: 0.5, max: 6, step: 0.1, unit: 's', def: 2.5 },
    ],
  },
  {
    type: 'longShadow', label: 'Long Shadow', Icon: MoveDownRight, desc: 'Flat-design extruded shadow', group: 'Stylize', color: '#64748b',
    params: [
      { key: 'longShadowColor', kind: 'color', label: 'Color', def: 'rgba(0,0,0,0.35)' },
      { key: 'longShadowLength', kind: 'range', label: 'Length', min: 4, max: 200, unit: 'px', def: 60 },
      { key: 'longShadowAngle', kind: 'range', label: 'Angle', min: 0, max: 360, unit: '°', def: 45 },
      { key: 'longShadowFade', kind: 'bool', label: 'Fade with distance', def: true },
    ],
  },
  {
    type: 'outline', label: 'Outline', Icon: Square, desc: 'Sticker-style outline stroke', group: 'Stylize', color: '#f8fafc',
    params: [
      { key: 'outlineColor', kind: 'color', label: 'Color', def: '#ffffff' },
      { key: 'outlineWidth', kind: 'range', label: 'Width', min: 1, max: 20, step: 0.5, unit: 'px', def: 4 },
    ],
  },
  {
    type: 'strobe', label: 'Strobe', Icon: Lightbulb, desc: 'Flashing on/off opacity', group: 'Blur & Light', color: '#fde047',
    params: [
      { key: 'strobeRate', kind: 'range', label: 'Flashes / sec', min: 0.5, max: 20, step: 0.5, def: 6 },
      { key: 'strobeMinOpacity', kind: 'range', label: 'Off Opacity', min: 0, max: 100, unit: '%', def: 0 },
    ],
  },
  {
    type: 'colorAdjust', label: 'Adjust', Icon: SunMoon, desc: 'Brightness, contrast, saturation & hue', group: 'Color', color: '#fbbf24',
    params: [
      { key: 'adjBrightness', kind: 'range', label: 'Brightness', min: 0, max: 200, unit: '%', def: 110 },
      { key: 'adjContrast', kind: 'range', label: 'Contrast', min: 0, max: 200, unit: '%', def: 110 },
      { key: 'adjSaturation', kind: 'range', label: 'Saturation', min: 0, max: 300, unit: '%', def: 130 },
      { key: 'adjHue', kind: 'range', label: 'Hue Shift', min: -180, max: 180, unit: '°', def: 0 },
    ],
  },
  {
    type: 'blackAndWhite', label: 'B & W', Icon: Contrast, desc: 'Cinematic monochrome', group: 'Color', color: '#e4e4e7',
    params: [
      { key: 'bwContrast', kind: 'range', label: 'Contrast', min: 50, max: 200, unit: '%', def: 100 },
      { key: 'bwBrightness', kind: 'range', label: 'Brightness', min: 50, max: 200, unit: '%', def: 100 },
    ],
  },
  { type: 'sepia', label: 'Sepia', Icon: Coffee, desc: 'Vintage warm tone', group: 'Color', color: '#d6a36a', params: [] },
  { type: 'invert', label: 'Invert', Icon: CircleSlash, desc: 'Negative colors', group: 'Color', color: '#a1a1aa', params: [] },
  {
    type: 'hueCycle', label: 'Hue Cycle', Icon: Rainbow, desc: 'Animated rainbow hue rotation', group: 'Color', color: '#f472b6',
    params: [{ key: 'hueSpeed', kind: 'range', label: 'Speed', min: 1, max: 30, def: 6 }],
  },
  {
    type: 'wave', label: 'Wave', Icon: Waves, desc: 'Sine-wave warp displacement', group: 'Distort', color: '#22d3ee',
    params: [
      { key: 'waveDirection', kind: 'segment', label: 'Direction', def: 'horizontal', options: [{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }] },
      { key: 'waveFrequency', kind: 'range', label: 'Frequency', min: 1, max: 20, def: 6 },
      { key: 'waveAmplitude', kind: 'range', label: 'Amplitude', min: 2, max: 60, unit: 'px', def: 16 },
      { key: 'waveSpeed', kind: 'range', label: 'Speed', min: 0, max: 15, step: 0.5, def: 4 },
    ],
  },
  {
    type: 'wobble', label: 'Wobble', Icon: Activity, desc: 'Organic jelly bounce', group: 'Distort', color: '#34d399',
    params: [
      { key: 'wobbleAmount', kind: 'range', label: 'Amount', min: 2, max: 30, def: 12 },
      { key: 'wobbleSpeed', kind: 'range', label: 'Speed', min: 1, max: 20, def: 6 },
    ],
  },
  {
    type: 'shatter', label: 'Shatter', Icon: Boxes, desc: 'Fragmented geometric shards', group: 'Distort', color: '#fb923c',
    params: [
      { key: 'shatterPieces', kind: 'range', label: 'Pieces', min: 4, max: 64, def: 16 },
      { key: 'shatterSpread', kind: 'range', label: 'Spread', min: 10, max: 200, unit: 'px', def: 60 },
      { key: 'shatterRotation', kind: 'range', label: 'Spin', min: 0, max: 100, unit: '%', def: 50 },
    ],
  },
  {
    type: 'pixelate', label: 'Pixelate', Icon: Grid3x3, desc: 'Retro mosaic blocks', group: 'Stylize', color: '#4ade80',
    params: [{ key: 'pixelSize', kind: 'range', label: 'Block Size', min: 2, max: 40, unit: 'px', def: 10 }],
  },
  {
    type: 'rgbSplit', label: 'RGB Split', Icon: Columns2, desc: 'Chromatic aberration', group: 'Stylize', color: '#fb7185',
    params: [
      { key: 'splitAmount', kind: 'range', label: 'Offset', min: 1, max: 40, unit: 'px', def: 8 },
      { key: 'splitAngle', kind: 'range', label: 'Angle', min: 0, max: 360, unit: '°', def: 0 },
      { key: 'splitAnimated', kind: 'bool', label: 'Jitter over time', def: true },
    ],
  },
  {
    type: 'glitch', label: 'Glitch', Icon: Zap, desc: 'Slice jitter & RGB tearing', group: 'Stylize', color: '#e879f9',
    params: [
      { key: 'glitchAmount', kind: 'range', label: 'Amount', min: 2, max: 40, def: 18 },
      { key: 'glitchSlices', kind: 'range', label: 'Slices', min: 3, max: 30, def: 10 },
      { key: 'glitchSpeed', kind: 'range', label: 'Speed', min: 1, max: 30, def: 14 },
      { key: 'glitchRgb', kind: 'bool', label: 'RGB channel tearing', def: true },
    ],
  },
  {
    type: 'noise', label: 'Noise', Icon: Tv, desc: 'Film grain & static', group: 'Stylize', color: '#a3a3a3',
    params: [
      { key: 'noiseDensity', kind: 'range', label: 'Density', min: 10, max: 100, unit: '%', def: 50 },
      { key: 'noiseSize', kind: 'range', label: 'Grain Size', min: 1, max: 6, unit: 'px', def: 2 },
      { key: 'noiseColor', kind: 'bool', label: 'RGB chromatic grain', def: false },
      { key: 'noiseAnimated', kind: 'bool', label: 'Animated grain', def: true },
    ],
  },
];

const GROUPS: FilterMeta['group'][] = ['Blur & Light', 'Color', 'Distort', 'Stylize'];

function defaultsFor(meta: FilterMeta): Partial<LayerFilterItem> {
  const out: Record<string, unknown> = {};
  meta.params.forEach((p) => (out[p.key] = p.def));
  return out as Partial<LayerFilterItem>;
}

export function FilterInspectorSection() {
  const { selectedLayer, updateLayer, currentTime, setAnimPropValue, toggleKeyframe } = useMotion();

  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Resolve current filter stack (migrating legacy single filter if present)
  const filters: LayerFilterItem[] = useMemo(() => {
    if (!selectedLayer) return [];
    if (selectedLayer.filters && Array.isArray(selectedLayer.filters)) {
      return selectedLayer.filters;
    }
    if (selectedLayer.filterType && selectedLayer.filterType !== 'none') {
      return [
        {
          id: 'filter_init',
          type: selectedLayer.filterType,
          enabled: true,
          intensity: selectedLayer.filterIntensity ?? 100,
          blurRadius: selectedLayer.filterBlurRadius,
          glowColor: selectedLayer.filterGlowColor,
          glowRadius: selectedLayer.filterGlowRadius,
          waveFrequency: selectedLayer.filterWaveFrequency,
          waveAmplitude: selectedLayer.filterWaveAmplitude,
          waveSpeed: selectedLayer.filterWaveSpeed,
          bwContrast: selectedLayer.filterBwContrast,
          glitchAmount: selectedLayer.filterGlitchAmount,
          glitchSlices: selectedLayer.filterGlitchSlices,
          glitchSpeed: selectedLayer.filterGlitchSpeed,
          noiseDensity: selectedLayer.filterNoiseDensity,
          noiseColor: selectedLayer.filterNoiseColor,
          shatterPieces: selectedLayer.filterShatterPieces,
          shatterSpread: selectedLayer.filterShatterSpread,
          wobbleAmount: selectedLayer.filterWobbleAmount,
          wobbleSpeed: selectedLayer.filterWobbleSpeed,
        },
      ];
    }
    return [];
  }, [selectedLayer]);

  if (!selectedLayer || selectedLayer.type === 'audio') return null;
  const layerId = selectedLayer.id;

  const activeCount = filters.filter((f) => f.enabled !== false && f.type !== 'none').length;
  const masterKeyed = (selectedLayer.keyframes?.filterIntensity?.length ?? 0) > 0;
  const masterValue = masterKeyed
    ? getInterpolatedValue(selectedLayer, 'filterIntensity', currentTime)
    : selectedLayer.fxMix ?? 100;

  const commitFilters = (newFilters: LayerFilterItem[]) => {
    // Note: filterIntensity is no longer overwritten here — it is the keyframable master mix track.
    updateLayer(layerId, {
      filters: newFilters,
      filterType: newFilters[0]?.type || 'none',
    });
  };

  const handleAddFilter = (meta: FilterMeta) => {
    const newId = uid('fx');
    const newItem: LayerFilterItem = { id: newId, type: meta.type, enabled: true, intensity: 100, ...defaultsFor(meta) };
    commitFilters([...filters, newItem]);
    setExpandedIds((prev) => ({ ...prev, [newId]: true }));
    setIsAddMenuOpen(false);
  };

  const handleUpdateItem = (id: string, updates: Partial<LayerFilterItem>) =>
    commitFilters(filters.map((f) => (f.id === id ? { ...f, ...updates } : f)));

  const handleDuplicate = (index: number) => {
    const copy = { ...filters[index], id: uid('fx') };
    const next = [...filters];
    next.splice(index + 1, 0, copy);
    commitFilters(next);
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= filters.length) return;
    const reordered = [...filters];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    commitFilters(reordered);
  };

  const setMaster = (v: number) => {
    if (masterKeyed) setAnimPropValue(layerId, 'filterIntensity', v);
    else updateLayer(layerId, { fxMix: v });
  };
  const toggleMasterKey = () => {
    // Seed the track's base value with the current static mix so the first keyframe matches what you see
    if (!masterKeyed) updateLayer(layerId, { filterIntensity: selectedLayer.fxMix ?? 100 }, true);
    toggleKeyframe(layerId, 'filterIntensity');
  };

  const renderParam = (item: LayerFilterItem, p: ParamDef) => {
    const raw = item[p.key];
    if (p.kind === 'range') {
      return (
        <SliderRow
          key={p.key}
          label={p.label}
          value={typeof raw === 'number' ? raw : p.def}
          min={p.min}
          max={p.max}
          step={p.step}
          unit={p.unit}
          onChange={(v) => handleUpdateItem(item.id, { [p.key]: v } as Partial<LayerFilterItem>)}
        />
      );
    }
    if (p.kind === 'color') {
      return (
        <ColorPickerWithAlpha
          key={p.key}
          label={p.label}
          color={typeof raw === 'string' ? raw : p.def}
          onChange={(c) => handleUpdateItem(item.id, { [p.key]: c } as Partial<LayerFilterItem>)}
        />
      );
    }
    if (p.kind === 'bool') {
      return (
        <ToggleRow
          key={p.key}
          label={p.label}
          checked={typeof raw === 'boolean' ? raw : p.def}
          onChange={(v) => handleUpdateItem(item.id, { [p.key]: v } as Partial<LayerFilterItem>)}
        />
      );
    }
    return (
      <Segmented
        key={p.key}
        label={p.label}
        value={typeof raw === 'string' ? raw : p.def}
        options={p.options}
        onChange={(v) => handleUpdateItem(item.id, { [p.key]: v } as Partial<LayerFilterItem>)}
      />
    );
  };

  return (
    <InspectorSection
      id="fx-stack"
      title="Filters & FX Stack"
      icon={Wand2}
      accent="pink"
      badge={
        activeCount > 0 ? (
          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-pink-400/15 text-pink-300 font-mono">
            {activeCount} active
          </span>
        ) : null
      }
      actions={
        <button
          type="button"
          onClick={() => setIsAddMenuOpen((prev) => !prev)}
          className="mfx-btn-accent text-[10px] flex items-center gap-1"
          title="Add a filter to the layer FX stack"
        >
          <Plus className="w-3 h-3" /> Add FX
        </button>
      }
    >
      {/* Add Filter Library */}
      {isAddMenuOpen && (
        <div className="rounded-lg border border-pink-400/30 bg-[#121216] p-2 space-y-2 shadow-xl">
          {GROUPS.map((g) => (
            <div key={g}>
              <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-zinc-500 mb-1">{g}</div>
              <div className="grid grid-cols-4 gap-1">
                {AVAILABLE_FILTERS.filter((m) => m.group === g).map((meta) => {
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={meta.type}
                      type="button"
                      onClick={() => handleAddFilter(meta)}
                      className="p-1.5 rounded-md bg-[#1a1a20] hover:bg-[#22222a] border border-[#2a2a33] hover:border-[var(--accent)] transition cursor-pointer flex flex-col items-center gap-1 group"
                      title={meta.desc}
                    >
                      <Icon className="w-3.5 h-3.5" style={{ color: meta.color }} />
                      <span className="text-[9.5px] font-medium text-zinc-300 group-hover:text-white truncate max-w-full">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Master mix (keyframable) */}
      {filters.length > 0 && (
        <div className="mfx-subcard">
          <SliderRow
            label="Master FX Mix"
            value={masterValue}
            min={0}
            max={100}
            unit="%"
            keyframed={hasKeyframeAtTime(selectedLayer, 'filterIntensity', currentTime)}
            onToggleKeyframe={toggleMasterKey}
            hint="Scales every filter's intensity. Add keyframes to animate the whole FX stack in or out."
            onChange={setMaster}
          />
          {masterKeyed && (
            <div className="text-[9.5px] text-pink-300/80 mt-1">Animated — edits record keyframes at the playhead.</div>
          )}
        </div>
      )}

      {/* Filter FX Stack Cards */}
      {filters.length === 0 ? (
        <div className="py-4 px-2 text-center border border-dashed border-[#2a2a34] rounded-lg bg-[#121216] space-y-2">
          <Layers className="w-5 h-5 mx-auto text-zinc-600" />
          <p className="text-[11px] text-zinc-400">No filters on this layer yet.</p>
          <div className="flex flex-wrap items-center justify-center gap-1 pt-1">
            {['glow', 'dropShadow', 'blur', 'colorAdjust', 'rgbSplit', 'glitch'].map((t) => {
              const f = AVAILABLE_FILTERS.find((m) => m.type === t)!;
              return (
                <button
                  key={f.type}
                  type="button"
                  onClick={() => handleAddFilter(f)}
                  className="text-[9.5px] px-2 py-0.5 rounded-full bg-[#1c1c24] hover:bg-[#262630] text-zinc-300 hover:text-white border border-[#30303c] transition cursor-pointer"
                >
                  + {f.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {filters.map((item, index) => {
            const meta = AVAILABLE_FILTERS.find((f) => f.type === item.type);
            const Icon = meta?.Icon || Wand2;
            const isExpanded = expandedIds[item.id] ?? false;
            const enabled = item.enabled !== false;

            return (
              <div
                key={item.id}
                className={`rounded-md border transition overflow-hidden ${
                  enabled ? 'bg-[#141418] border-[#2a2a33]' : 'bg-[#111114] border-[#202026] opacity-60'
                }`}
                style={{ borderLeft: `2px solid ${meta?.color ?? '#a1a1aa'}` }}
              >
                <div className="px-1.5 py-1 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setExpandedIds((prev) => ({ ...prev, [item.id]: !isExpanded }))}
                    className="flex items-center gap-1.5 truncate flex-1 cursor-pointer text-left"
                  >
                    <ChevronDown className={`w-3 h-3 text-zinc-500 transition-transform ${isExpanded ? '' : '-rotate-90'}`} />
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: meta?.color }} />
                    <span className="text-[11px] font-semibold text-zinc-200 truncate">{meta?.label || item.type}</span>
                    <span className="text-[10px] font-mono text-zinc-500">{Math.round(item.intensity ?? 100)}%</span>
                  </button>

                  <div className="flex items-center">
                    <IconBtn title={enabled ? 'Disable filter' : 'Enable filter'} onClick={() => handleUpdateItem(item.id, { enabled: !enabled })}>
                      {enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </IconBtn>
                    <IconBtn title="Move up (applied earlier)" disabled={index === 0} onClick={() => handleMove(index, 'up')}>
                      <ArrowUp className="w-3 h-3" />
                    </IconBtn>
                    <IconBtn title="Move down (applied later)" disabled={index === filters.length - 1} onClick={() => handleMove(index, 'down')}>
                      <ArrowDown className="w-3 h-3" />
                    </IconBtn>
                    <IconBtn title="Duplicate filter" onClick={() => handleDuplicate(index)}>
                      <Copy className="w-3 h-3" />
                    </IconBtn>
                    <IconBtn title="Remove filter" danger onClick={() => commitFilters(filters.filter((f) => f.id !== item.id))}>
                      <Trash2 className="w-3 h-3" />
                    </IconBtn>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-2 pb-2 pt-1.5 border-t border-[#202027] space-y-2">
                    <SliderRow
                      label="Intensity"
                      value={item.intensity ?? 100}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => handleUpdateItem(item.id, { intensity: v })}
                    />
                    {meta?.params.map((p) => renderParam(item, p))}
                    {meta && meta.params.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleUpdateItem(item.id, { intensity: 100, ...defaultsFor(meta) })}
                        className="text-[10px] text-zinc-500 hover:text-zinc-200 cursor-pointer"
                      >
                        Reset to defaults
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </InspectorSection>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`p-1 rounded transition ${
        disabled
          ? 'text-zinc-700 cursor-not-allowed'
          : danger
          ? 'text-zinc-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer'
          : 'text-zinc-500 hover:text-white hover:bg-white/5 cursor-pointer'
      }`}
    >
      {children}
    </button>
  );
}
