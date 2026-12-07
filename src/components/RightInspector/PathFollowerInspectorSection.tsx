'use client';

import React, { useRef } from 'react';
import {
  Route,
  PenTool,
  Sparkles,
  Sliders,
  Eye,
  Circle,
  Star,
  ArrowRight,
  Upload,
  Plus,
  Trash2,
  RotateCcw,
  Maximize2,
  Smile,
  Layers,
  Diamond,
} from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { FollowerType, Layer, PathPoint } from '@/types/motion';
import { PATH_PRESETS } from '@/modules/renderers/pathFollower';
import { STICKER_PRESETS } from '@/modules/assets/stickers';
import { getInterpolatedValue } from '@/modules/keyframes/evaluator';
import { ColorPickerWithAlpha } from './ColorPickerWithAlpha';
import { RangeField } from './ui';

const EMOJI_PRESETS = ['✨', '🚀', '🔥', '⭐', '💎', '💫', '🟣', '⚡', '🛸', '🎯'];

export function PathFollowerInspectorSection() {
  const {
    selectedLayer,
    updateLayer,
    setAnimPropValue,
    toggleKeyframe,
    addStartAndEndKeyframes,
    currentTime,
    isAutoKeyframe,
  } = useMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!selectedLayer || selectedLayer.shapeType !== 'pathFollower') return null;

  const points = selectedLayer.pathPoints || [];
  const followerCount = selectedLayer.followerCount ?? 5;
  const followerType: FollowerType = selectedLayer.followerType || 'circle';
  const followerSize = selectedLayer.followerSize ?? 22;
  const followerSpeed = selectedLayer.followerSpeed ?? 3.0;
  const followerSpacing = selectedLayer.followerSpacing ?? 0.14;
  const fadeStart = Math.round((selectedLayer.followerFadeStart ?? 0.75) * 100);
  const fadeIn = selectedLayer.followerFadeIn ?? true;
  const scaleDown = selectedLayer.followerScaleDown ?? true;
  const orientToPath = selectedLayer.followerOrientToPath ?? true;
  const showTrack = selectedLayer.showPathTrack !== false;
  const isPenEditing = selectedLayer.isPenEditing ?? false;

  const hasKeyframes = Boolean(selectedLayer.keyframes?.followerProgress?.length);
  const progress = hasKeyframes
    ? getInterpolatedValue(selectedLayer, 'followerProgress', currentTime)
    : (selectedLayer.followerProgress ?? 100);

  const hasKf = selectedLayer.keyframes?.followerProgress?.some(
    (k) => Math.abs(k.time - currentTime) < 0.04
  );

  const handleProgressChange = (val: number) => {
    if (hasKeyframes || isAutoKeyframe) {
      setAnimPropValue(selectedLayer.id, 'followerProgress', val, true);
    } else {
      updateLayer(selectedLayer.id, { followerProgress: val });
    }
  };

  const handleApplyPreset = (presetKey: string) => {
    const preset = PATH_PRESETS[presetKey];
    if (preset) {
      updateLayer(selectedLayer.id, {
        pathPoints: preset.map((p) => ({ ...p })),
      });
    }
  };

  const handleAddAnchorPoint = () => {
    const last = points[points.length - 1] || { x: 0, y: 0 };
    const secondLast = points[points.length - 2] || { x: -50, y: 0 };
    const dx = last.x - secondLast.x || 60;
    const dy = last.y - secondLast.y || 0;
    const newPoint: PathPoint = {
      x: last.x + dx,
      y: last.y + dy,
      cp1x: last.x + dx * 0.4,
      cp1y: last.y + dy * 0.4,
      cp2x: last.x + dx * 0.7,
      cp2y: last.y + dy * 0.7,
    };
    updateLayer(selectedLayer.id, {
      pathPoints: [...points, newPoint],
    });
  };

  const handleRemovePoint = (idx: number) => {
    if (points.length <= 2) return;
    const updated = points.filter((_, i) => i !== idx);
    updateLayer(selectedLayer.id, { pathPoints: updated });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        updateLayer(selectedLayer.id, {
          followerType: 'image',
          followerImageSrc: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="mfx-panel p-2.5 rounded-lg space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
          <Route className="w-3.5 h-3.5 text-purple-400" />
          Move Along Path
        </span>
        <button
          type="button"
          onClick={() =>
            updateLayer(selectedLayer.id, { isPenEditing: !isPenEditing })
          }
          className={`flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border transition cursor-pointer ${
            isPenEditing
              ? 'bg-purple-600 text-white border-purple-400 font-bold shadow-sm'
              : 'bg-[#121214] text-zinc-400 border-[#2c2c32] hover:text-white'
          }`}
          title="Toggle interactive pen editing on the canvas"
        >
          <PenTool className="w-3 h-3" />
          <span>{isPenEditing ? 'PEN ACTIVE' : 'EDIT PATH'}</span>
        </button>
      </div>

      {/* Path Presets Bar */}
      <div>
        <label className="text-[11px] text-zinc-400 block mb-1">Path Presets</label>
        <div className="grid grid-cols-3 gap-1">
          {[
            { key: 'wave', label: 'Wave' },
            { key: 'sCurve', label: 'S-Curve' },
            { key: 'loop', label: 'Loop' },
            { key: 'arc', label: 'Arc' },
            { key: 'circle', label: 'Circle' },
            { key: 'rect', label: 'Rect' },
            { key: 'poly', label: 'Poly' },
            { key: 'zigzag', label: 'Zigzag' },
            { key: 'spiral', label: 'Spiral' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleApplyPreset(item.key)}
              className="py-1 rounded bg-[#121214] hover:bg-[#202026] border border-[#2c2c32] hover:border-purple-500/50 text-[10px] text-zinc-300 transition"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Keyframeable Follower Travel Progress */}
      <div className="pt-2 border-t border-[#242428] space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <div className="flex items-center gap-1.5">
            <span>Travel Progress</span>
            <button
              type="button"
              onClick={() => toggleKeyframe(selectedLayer.id, 'followerProgress')}
              title={hasKf ? 'Remove keyframe at playhead' : 'Add keyframe at playhead'}
              className={`p-1 rounded transition cursor-pointer ${
                hasKf
                  ? 'text-purple-400 bg-purple-950/60 hover:bg-purple-900/60'
                  : 'text-zinc-600 hover:text-zinc-300'
              }`}
            >
              <Diamond className={`w-3 h-3 ${hasKf ? 'fill-purple-400' : ''}`} />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-purple-300 font-semibold">{Math.round(progress)}%</span>
            <button
              type="button"
              onClick={() => addStartAndEndKeyframes(selectedLayer.id, 'followerProgress', 0, 100, followerSpeed)}
              className="text-[9px] px-1.5 py-0.5 rounded bg-[#1e1e24] hover:bg-purple-950 text-zinc-300 hover:text-zinc-100 border border-[#303038] hover:border-purple-600 transition"
              title="Add 0% start and 100% end keyframes"
            >
              0%→100%
            </button>
          </div>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={Math.round(progress)}
          onChange={(e) => handleProgressChange(parseInt(e.target.value, 10))}
          className="w-full accent-purple-500 cursor-pointer"
        />
      </div>

      {/* Follower Count & Speed */}
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#242428]">
        <div>
          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
            <span>Item Count</span>
          </div>
          <RangeField
            min="1"
            max="20"
            step="1"
            value={followerCount}
            onChange={(e) =>
              updateLayer(selectedLayer.id, {
                followerCount: parseInt(e.target.value, 10),
              })
            }
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
            <span>Cycle Speed</span>
          </div>
          <RangeField
            min="0.5"
            max="8.0"
            step="0.1"
            value={followerSpeed}
            onChange={(e) =>
              updateLayer(selectedLayer.id, {
                followerSpeed: parseFloat(e.target.value),
              })
            }
            unit="s"
          />
        </div>
      </div>

      {/* Follower Spacing / Stagger */}
      <div>
        <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
          <span>Stagger / Spacing Between Items</span>
          <span className="font-mono text-white">
            {Math.round(followerSpacing * 100)}%
          </span>
        </div>
        <RangeField
          min="0.02"
          max="0.4"
          step="0.01"
          value={followerSpacing}
          onChange={(e) =>
            updateLayer(selectedLayer.id, {
              followerSpacing: parseFloat(e.target.value),
            })
          }
        />
      </div>

      {/* Follower Type Selector */}
      <div className="pt-2 border-t border-[#242428]">
        <label className="text-[11px] text-zinc-400 block mb-1.5">
          Follower Shape / Media
        </label>
        <div className="grid grid-cols-4 gap-1 mb-2">
          {[
            { type: 'circle', label: 'Circle' },
            { type: 'star', label: 'Star' },
            { type: 'sparkle', label: 'Sparkle' },
            { type: 'arrow', label: 'Arrow' },
            { type: 'rect', label: 'Pill' },
            { type: 'emoji', label: 'Emoji' },
            { type: 'image', label: 'Image' },
            { type: 'layer', label: 'Layer' },
          ].map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() =>
                updateLayer(selectedLayer.id, {
                  followerType: item.type as FollowerType,
                })
              }
              className={`py-1 rounded border text-[10px] capitalize transition text-center ${
                followerType === item.type
                  ? 'bg-purple-600/20 border-purple-500 text-purple-200 font-semibold'
                  : 'bg-[#121214] border-[#2c2c32] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {followerType === 'layer' && <FollowerLayerPicker />}

        {/* If Emoji Type */}
        {followerType === 'emoji' && (
          <div className="space-y-1.5 p-2 rounded bg-[#121214] border border-[#2c2c32]">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-zinc-400">Quick Emojis:</span>
              <div className="flex gap-1 flex-wrap">
                {EMOJI_PRESETS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() =>
                      updateLayer(selectedLayer.id, { followerEmoji: em })
                    }
                    className="w-6 h-6 rounded bg-[#1c1c20] hover:bg-[#282830] text-xs transition"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-400">Custom:</span>
              <input
                type="text"
                value={selectedLayer.followerEmoji || '✨'}
                onChange={(e) =>
                  updateLayer(selectedLayer.id, { followerEmoji: e.target.value })
                }
                className="w-16 bg-[#1a1a1e] border border-[#303038] text-center rounded text-sm py-0.5 outline-none"
              />
            </div>
          </div>
        )}

        {/* If Image Type */}
        {followerType === 'image' && (
          <div className="space-y-2 p-2 rounded bg-[#121214] border border-[#2c2c32]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-zinc-400">Follower PNG / Sticker</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 py-1 px-2 rounded bg-purple-600/20 text-purple-300 border border-purple-500/40 text-[10px] hover:bg-purple-600/30 transition cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Upload Custom</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
              />
            </div>

            {/* Sticker Presets for fast selection */}
            <div className="flex gap-1.5 items-center">
              <span className="text-[9px] text-zinc-500">Preset:</span>
              {STICKER_PRESETS.map((stk) => (
                <button
                  key={stk.id}
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.id, {
                      followerImageSrc: stk.dataUrl,
                      followerType: 'image',
                    })
                  }
                  className="w-6 h-6 rounded bg-[#1c1c20] hover:bg-[#25252b] border border-[#28282e] text-xs flex items-center justify-center transition"
                  title={`Use ${stk.name}`}
                >
                  {stk.emoji}
                </button>
              ))}
            </div>

            {selectedLayer.followerImageSrc && (
              <div className="flex items-center gap-2 pt-1 border-t border-[#242428]">
                <img
                  src={selectedLayer.followerImageSrc}
                  alt="Follower item"
                  className="w-7 h-7 object-contain rounded bg-black/40 border border-white/10"
                />
                <span className="text-[10px] text-emerald-400">Custom Image Active</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Follower Size & Color */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
            <span>Item Size</span>
          </div>
          <RangeField
            min="8"
            max={followerType === 'layer' ? 240 : 80}
            step="1"
            value={followerSize}
            onChange={(e) =>
              updateLayer(selectedLayer.id, {
                followerSize: parseInt(e.target.value, 10),
              })
            }
            unit="px"
          />
        </div>

      </div>

      <ColorPickerWithAlpha
        label="Follower Item Color"
        color={selectedLayer.followerColor || selectedLayer.fill || '#38bdf8'}
        onChange={(val) =>
          updateLayer(selectedLayer.id, {
            followerColor: val,
            fill: val,
          })
        }
      />

      {/* Customizable Fade-Away Transition Section */}
      <div className="pt-2 border-t border-[#242428] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-purple-400" />
            Fade Away at End
          </span>
          <span className="text-[10px] font-mono text-purple-300">
            from {fadeStart}% to 100%
          </span>
        </div>

        {/* Fade Start Position */}
        <div>
          <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
            <span>Fade Out Threshold</span>
            <span className="font-mono text-white">Starts at {fadeStart}%</span>
          </div>
          <RangeField
            min="40"
            max="95"
            step="1"
            value={fadeStart}
            onChange={(e) =>
              updateLayer(selectedLayer.id, {
                followerFadeStart: parseInt(e.target.value, 10) / 100,
              })
            }
          />
        </div>

        {/* Transition Options */}
        <div className="space-y-1 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-400">Smooth Fade In at Start</span>
            <input
              type="checkbox"
              checked={fadeIn}
              onChange={(e) =>
                updateLayer(selectedLayer.id, { followerFadeIn: e.target.checked })
              }
              className="rounded accent-purple-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-400">Shrink as it Fades (Scale Down)</span>
            <input
              type="checkbox"
              checked={scaleDown}
              onChange={(e) =>
                updateLayer(selectedLayer.id, { followerScaleDown: e.target.checked })
              }
              className="rounded accent-purple-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-400">Orient to Path (Rotate along curve)</span>
            <input
              type="checkbox"
              checked={orientToPath}
              onChange={(e) =>
                updateLayer(selectedLayer.id, {
                  followerOrientToPath: e.target.checked,
                })
              }
              className="rounded accent-purple-500 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Guide Path Track Appearance */}
      <div className="pt-2 border-t border-[#242428] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-zinc-300">Show Guide Path Line</span>
          <input
            type="checkbox"
            checked={showTrack}
            onChange={(e) =>
              updateLayer(selectedLayer.id, { showPathTrack: e.target.checked })
            }
            className="rounded accent-purple-500 cursor-pointer"
          />
        </div>

        {showTrack && (
          <div className="space-y-2">
            <ColorPickerWithAlpha
              label="Track Color"
              color={selectedLayer.pathTrackColor || '#6366f1'}
              onChange={(val) =>
                updateLayer(selectedLayer.id, { pathTrackColor: val })
              }
            />

            <div className="flex items-center justify-between bg-[#121214] px-2 py-1.5 rounded border border-[#2c2c32]">
              <span className="text-[10px] text-zinc-300">Dashed Flow</span>
              <input
                type="checkbox"
                checked={selectedLayer.pathTrackDashed ?? true}
                onChange={(e) =>
                  updateLayer(selectedLayer.id, {
                    pathTrackDashed: e.target.checked,
                  })
                }
                className="rounded accent-purple-500 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-[10px] text-zinc-400 block mb-1">Track Line Thickness</label>
              <div className="relative flex items-center">
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={selectedLayer.pathTrackWidth ?? 2.5}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, {
                      pathTrackWidth: Math.max(0.5, parseFloat(e.target.value) || 1),
                    })
                  }
                  className="w-full bg-[#121214] border border-[#2c2c32] focus:border-purple-500 rounded px-2 py-1 pr-7 text-xs font-mono text-white outline-none"
                  placeholder="2.5"
                />
                <span className="absolute right-2 text-[10px] font-mono text-zinc-500 pointer-events-none">
                  px
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Anchor Points List & Pen Action */}
      <div className="pt-2 border-t border-[#242428] space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-zinc-400">
            Anchor Points ({points.length})
          </span>
          <button
            type="button"
            onClick={handleAddAnchorPoint}
            className="flex items-center gap-1 py-0.5 px-1.5 rounded bg-purple-600/20 text-purple-300 hover:bg-purple-600/30 border border-purple-500/40 text-[9px] transition cursor-pointer"
          >
            <Plus className="w-2.5 h-2.5" />
            <span>Add Point</span>
          </button>
        </div>

        <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
          {points.map((pt, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-1 rounded bg-[#121214] border border-[#242428] text-[9px] font-mono text-zinc-400"
            >
              <span>
                P{idx + 1}: ({Math.round(pt.x)}, {Math.round(pt.y)})
              </span>
              {points.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemovePoint(idx)}
                  className="text-zinc-500 hover:text-red-400 p-0.5 transition"
                  title="Remove point"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Choose scene layers to travel along the path. Items cycle through the picked layers in the
 * order they were picked; each one is drawn live, so its own animation keeps playing.
 */
function FollowerLayerPicker() {
  const { selectedLayer, layers, updateLayer } = useMotion();
  if (!selectedLayer) return null;
  const host = selectedLayer;
  const picked = (host.followerLayerIds ?? []).filter((id) => layers.some((l) => l.id === id));
  const options: Layer[] = layers.filter((l) => l.id !== host.id && l.type !== 'audio');
  const pickedLayers = picked.map((id) => layers.find((l) => l.id === id)!).filter(Boolean);
  const anyVisible = pickedLayers.some((l) => l.visible);

  const toggle = (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    updateLayer(host.id, { followerLayerIds: next });
  };

  return (
    <div className="space-y-2 p-2 rounded bg-[#121214] border border-[#2c2c32] mb-2">
      <div className="text-[10.5px] text-zinc-400 leading-snug">
        Pick the layers that should move along the path. With several picked, the items take turns (1, 2, 3, 1, …).
      </div>
      <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5">
        {options.length === 0 && <div className="text-[10.5px] text-zinc-500">Add another layer to the scene first.</div>}
        {options.map((l) => {
          const order = picked.indexOf(l.id);
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => toggle(l.id)}
              className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left text-[11px] cursor-pointer border transition ${
                order >= 0 ? 'bg-white/[0.06] border-zinc-500 text-white' : 'border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
              aria-pressed={order >= 0}
            >
              <span className="truncate">
                {l.name}
                {l.visible ? '' : ' (hidden)'}
              </span>
              {order >= 0 ? (
                <span className="shrink-0 text-[9px] font-mono min-w-[16px] text-center px-1 rounded bg-accent-600 text-white">{order + 1}</span>
              ) : (
                <span className="shrink-0 text-[9px] text-zinc-600">{l.type === 'shape' ? l.shapeType : l.type}</span>
              )}
            </button>
          );
        })}
      </div>
      {picked.length > 0 && (
        <>
          <div className="flex p-0.5 rounded-md bg-[#101013] border border-[#26262d] gap-0.5">
            {([
              { value: 'size', label: 'Use item size' },
              { value: 'original', label: 'Original size' },
            ] as const).map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => updateLayer(host.id, { followerLayerFit: o.value })}
                className={`flex-1 px-1.5 py-1 rounded text-[10px] font-medium transition cursor-pointer ${
                  (host.followerLayerFit ?? 'size') === o.value ? 'bg-[#2e2e35] text-zinc-50' : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <FollowerOrientation />
          <button
            type="button"
            onClick={() => pickedLayers.forEach((l, i) => updateLayer(l.id, { visible: !anyVisible }, i > 0))}
            className="w-full py-1 rounded bg-[#1c1c20] hover:bg-[#25252b] border border-[#2c2c34] text-[10.5px] text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            title="The path always shows the picked layers; this only affects the originals on the canvas"
          >
            <Eye className="w-3 h-3" />
            {anyVisible ? 'Hide the original layers on the canvas' : 'Show the original layers on the canvas'}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Manual orientation for layer items: a rotation offset on top of the path direction plus
 * mirror toggles, for layers whose artwork does not face the direction of travel.
 */
function FollowerOrientation() {
  const { selectedLayer, updateLayer } = useMotion();
  if (!selectedLayer) return null;
  const host = selectedLayer;
  const rot = host.followerLayerRotation ?? 0;
  const btn = (on: boolean) =>
    `flex-1 px-1.5 py-1 rounded text-[10px] font-medium transition cursor-pointer ${
      on ? 'bg-[#2e2e35] text-zinc-50' : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
    }`;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[10.5px] text-zinc-400">
        <span>Item orientation</span>
        {(rot !== 0 || host.followerLayerFlipX || host.followerLayerFlipY) && (
          <button
            type="button"
            onClick={() => updateLayer(host.id, { followerLayerRotation: 0, followerLayerFlipX: false, followerLayerFlipY: false })}
            className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>
      <div className="flex p-0.5 rounded-md bg-[#101013] border border-[#26262d] gap-0.5">
        {[0, 90, 180, 270].map((d) => (
          <button key={d} type="button" onClick={() => updateLayer(host.id, { followerLayerRotation: d })} className={btn(rot === d)}>
            {d}°
          </button>
        ))}
      </div>
      <RangeField
        min={-180}
        max={180}
        step={1}
        value={rot}
        unit="°"
        onChange={(e) => updateLayer(host.id, { followerLayerRotation: parseFloat(e.target.value) || 0 })}
      />
      <div className="flex p-0.5 rounded-md bg-[#101013] border border-[#26262d] gap-0.5">
        <button
          type="button"
          onClick={() => updateLayer(host.id, { followerLayerFlipX: !host.followerLayerFlipX })}
          className={btn(!!host.followerLayerFlipX)}
          aria-pressed={!!host.followerLayerFlipX}
        >
          Flip horizontal
        </button>
        <button
          type="button"
          onClick={() => updateLayer(host.id, { followerLayerFlipY: !host.followerLayerFlipY })}
          className={btn(!!host.followerLayerFlipY)}
          aria-pressed={!!host.followerLayerFlipY}
        >
          Flip vertical
        </button>
      </div>
    </div>
  );
}
