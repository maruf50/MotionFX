'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Film, Volume2, RefreshCw, TriangleAlert, Timer, LoaderCircle } from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import type { VideoFit } from '@/types/motion';
import { getVideoAsset, saveVideoAsset } from '@/modules/assets/videoStore';
import { probeVideoFile } from '@/modules/renderers/video';
import { InspectorSection, SelectRow, SliderRow, ToggleRow } from './ui';

const FIT_OPTIONS: { value: VideoFit; label: string }[] = [
  { value: 'cover', label: 'Cover (crop to fill)' },
  { value: 'contain', label: 'Contain (letterbox)' },
  { value: 'fill', label: 'Stretch to box' },
];

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s <= 0) return '–';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return m ? `${m}:${sec.toFixed(1).padStart(4, '0')}` : `${sec.toFixed(1)}s`;
};

const btn =
  'flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#14151b] hover:bg-[#1c1d26] border border-[#252733] hover:border-sky-500/40 text-[11px] text-zinc-300 transition cursor-pointer disabled:opacity-50';

/** Video clip controls: fit, trim, speed, loop, sound, length helpers and replace/relink. */
export function VideoInspectorSection() {
  const { selectedLayer, updateLayer, duration, setDuration } = useMotion();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [missingFor, setMissingFor] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState('');
  const assetId = selectedLayer?.type === 'video' ? selectedLayer.videoAssetId : undefined;

  // Is the file still in this browser's storage? (e.g. a project opened without embedded videos)
  useEffect(() => {
    let alive = true;
    if (!assetId) return;
    getVideoAsset(assetId).then((rec) => {
      if (alive) setMissingFor(rec ? null : assetId);
    });
    return () => {
      alive = false;
    };
  }, [assetId]);

  if (!selectedLayer || selectedLayer.type !== 'video') return null;
  const l = selectedLayer;
  const missing = !l.videoAssetId || missingFor === l.videoAssetId;
  const clip = l.videoDuration ?? 0;
  const trim = l.videoTrimStart ?? 0;
  const speed = l.videoSpeed ?? 1;
  const start = l.startTime ?? 0;
  const end = l.endTime ?? duration;
  const playable = clip > 0 ? (clip - trim) / speed : 0;

  const replace = async (file: File) => {
    setReplacing(true);
    setError('');
    try {
      const meta = await probeVideoFile(file);
      const id = await saveVideoAsset(file, file.name);
      updateLayer(l.id, {
        videoAssetId: id,
        videoName: file.name,
        videoDuration: meta.duration,
        videoNaturalWidth: meta.width,
        videoNaturalHeight: meta.height,
        videoTrimStart: Math.min(trim, Math.max(0, meta.duration - 0.1)),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReplacing(false);
    }
  };

  return (
    <>
      <InspectorSection id="video-clip" title="Video Clip" icon={Film} accent="sky">
        <div className="rounded bg-[#121318] border border-[#22232b] px-2 py-1.5 text-[10.5px] text-zinc-400 space-y-0.5">
          <div className="text-zinc-200 truncate" title={l.videoName}>{l.videoName || l.name}</div>
          <div className="flex justify-between font-mono">
            <span>{l.videoNaturalWidth && l.videoNaturalHeight ? `${l.videoNaturalWidth}×${l.videoNaturalHeight}` : '–'}</span>
            <span>source {fmt(clip)}</span>
            <span>on timeline {fmt(end - start)}</span>
          </div>
        </div>

        {missing && (
          <p className="flex gap-1.5 text-[10.5px] leading-snug text-amber-200/90" role="alert">
            <TriangleAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            This video file isn&apos;t stored in this browser. Choose the original file to relink it.
          </p>
        )}

        <SelectRow<VideoFit> label="Fit" value={l.videoFit ?? 'cover'} options={FIT_OPTIONS} onChange={(v) => updateLayer(l.id, { videoFit: v })} />

        <SliderRow
          label="Trim start"
          value={trim}
          min={0}
          max={Math.max(0.1, clip - 0.1)}
          step={0.05}
          decimals={2}
          unit="s"
          onChange={(v) => updateLayer(l.id, { videoTrimStart: v })}
          hint="Where in the source clip this layer starts playing"
        />
        <SliderRow
          label="Speed"
          value={speed}
          min={0.25}
          max={4}
          step={0.05}
          decimals={2}
          unit="×"
          onChange={(v) => updateLayer(l.id, { videoSpeed: v })}
        />
        <ToggleRow label="Loop clip" checked={!!l.videoLoop} onChange={(v) => updateLayer(l.id, { videoLoop: v })} hint="Repeat when the layer is longer than the clip" />
        <SliderRow
          label="Corner radius"
          value={l.borderRadius || 0}
          min={0}
          max={200}
          step={1}
          unit="px"
          onChange={(v) => updateLayer(l.id, { borderRadius: v })}
        />

        <div className="flex gap-1.5">
          <button
            type="button"
            className={btn}
            disabled={playable <= 0}
            title="Make the layer exactly as long as the (trimmed, sped-up) clip"
            onClick={() => updateLayer(l.id, { endTime: Math.min(duration, start + playable) })}
          >
            <Timer className="w-3.5 h-3.5 text-sky-300" /> Match clip length
          </button>
          <button
            type="button"
            className={btn}
            disabled={playable <= 0}
            title="Extend or shorten the composition so the whole clip plays"
            onClick={() => {
              const newDur = Math.max(1, Math.round((start + playable) * 100) / 100);
              setDuration(newDur);
              updateLayer(l.id, { endTime: start + playable });
            }}
          >
            <Timer className="w-3.5 h-3.5 text-sky-300" /> Fit composition
          </button>
        </div>

        <button type="button" className={`${btn} w-full`} disabled={replacing} onClick={() => fileRef.current?.click()}>
          {replacing ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-sky-300" />}
          {missing ? 'Relink video file' : 'Replace video'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) replace(f);
          }}
        />
        {error && <p className="text-[10.5px] text-rose-300" role="alert">{error}</p>}
      </InspectorSection>

      <InspectorSection id="video-audio" title="Clip Sound" icon={Volume2} accent="pink">
        <ToggleRow label="Mute clip" checked={!!l.videoMuted} onChange={(v) => updateLayer(l.id, { videoMuted: v })} />
        <SliderRow
          label="Volume"
          value={l.videoVolume ?? 100}
          min={0}
          max={150}
          step={1}
          unit="%"
          onChange={(v) => updateLayer(l.id, { videoVolume: v })}
        />
      </InspectorSection>
    </>
  );
}
