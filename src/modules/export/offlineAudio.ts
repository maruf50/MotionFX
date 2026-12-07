/* ==========================================================================
   Renders the whole soundtrack of an export ahead of time with an
   OfflineAudioContext: audio layers (sound effects and custom audio) plus the
   sound of video clips, each placed at its exact timeline position.
   ========================================================================== */
import type { Layer } from '@/types/motion';
import { playSoundEffect } from '../audio/audioEngine';
import { getVideoAsset } from '../assets/videoStore';

export const EXPORT_SAMPLE_RATE = 48000;

async function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer | null> {
  try {
    return await ctx.decodeAudioData(data);
  } catch {
    return null; // no audio track, or a codec the browser can't decode
  }
}

/** True when the export has anything to hear. */
export function hasExportAudio(layers: Layer[]): boolean {
  return layers.some(
    (l) =>
      (l.type === 'audio' && l.visible && !l.audioMuted) ||
      (l.type === 'video' && l.visible && !l.videoMuted && Boolean(l.videoAssetId))
  );
}

/** Mixes every audible layer into one stereo buffer of `duration` seconds, or null if nothing is audible. */
export async function renderExportAudio(layers: Layer[], duration: number): Promise<AudioBuffer | null> {
  if (!hasExportAudio(layers) || typeof OfflineAudioContext === 'undefined') return null;
  const length = Math.max(1, Math.ceil(duration * EXPORT_SAMPLE_RATE));
  const ctx = new OfflineAudioContext(2, length, EXPORT_SAMPLE_RATE);
  let scheduled = 0;

  for (const l of layers) {
    if (l.type !== 'audio' || !l.visible || l.audioMuted) continue;
    const st = Math.max(0, l.startTime ?? 0);
    if (st >= duration) continue;
    const vol = typeof l.audioVolume === 'number' ? l.audioVolume : 80;
    const pitch = typeof l.audioPitch === 'number' ? l.audioPitch : 1.0;

    if (l.audioType === 'custom' && l.audioCustomUrl) {
      try {
        const data = await (await fetch(l.audioCustomUrl)).arrayBuffer();
        const buffer = await decode(ctx, data);
        if (!buffer) continue;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = Boolean(l.audioLoop);
        src.playbackRate.value = Math.max(0.2, Math.min(4.0, pitch || 1.0));
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0, Math.min(1.5, vol / 100));
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(st);
        scheduled++;
      } catch (err) {
        console.warn('Export: custom audio skipped', err);
      }
    } else {
      // Same synthesis as playback, scheduled at the layer's start time
      playSoundEffect(
        l.soundEffect || 'whoosh',
        vol,
        pitch,
        ctx.destination,
        Math.max(0.1, (l.endTime ?? duration) - st),
        st
      );
      scheduled++;
    }
  }

  for (const l of layers) {
    if (l.type !== 'video' || !l.visible || l.videoMuted || !l.videoAssetId) continue;
    const st = Math.max(0, l.startTime ?? 0);
    const en = Math.min(duration, l.endTime ?? duration);
    if (st >= en) continue;
    const asset = await getVideoAsset(l.videoAssetId);
    if (!asset?.blob) continue;
    const buffer = await decode(ctx, await asset.blob.arrayBuffer());
    if (!buffer) continue;

    const trim = Math.max(0, Math.min(buffer.duration, l.videoTrimStart ?? 0));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.max(0.25, Math.min(4, l.videoSpeed ?? 1));
    if (l.videoLoop) {
      src.loop = true;
      src.loopStart = trim;
      src.loopEnd = buffer.duration;
    }
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, (l.videoVolume ?? 100) / 100));
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(st, trim);
    src.stop(en);
    scheduled++;
  }

  if (!scheduled) return null;
  return ctx.startRendering();
}
