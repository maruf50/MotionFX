/* ==========================================================================
   Video layers — one hidden <video> element per layer, kept in step with
   the timeline and drawn onto the canvas like any other layer.

   - Playing: the element plays in real time; drift > 0.25 s is corrected.
   - Paused / scrubbing: the element seeks to the exact frame.
   - Sound goes through Web Audio so it can also be recorded into exports.
   ========================================================================== */
import type { Layer } from '@/types/motion';
import { getVideoAssetUrl } from '@/modules/assets/videoStore';
import { getAudioContext } from '@/modules/audio/audioEngine';
import { drawRoundedRect } from './shapes';

interface VideoEntry {
  el: HTMLVideoElement;
  assetId: string;
  status: 'loading' | 'ready' | 'missing' | 'error';
  gain: GainNode | null;
}

const entries = new Map<string, VideoEntry>();

/** Ask the editor to redraw (debounced to one frame) when a video frame becomes available. */
let redrawQueued = false;
function requestRedraw() {
  if (redrawQueued || typeof window === 'undefined') return;
  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    window.dispatchEvent(new Event('motionfx-media-frame'));
  });
}

function getEntry(layer: Layer): VideoEntry | null {
  if (typeof document === 'undefined' || !layer.videoAssetId) return null;
  const existing = entries.get(layer.id);
  if (existing && existing.assetId === layer.videoAssetId) return existing;
  if (existing) disposeEntry(layer.id);

  const el = document.createElement('video');
  el.playsInline = true;
  el.preload = 'auto';
  el.muted = false;
  const entry: VideoEntry = { el, assetId: layer.videoAssetId, status: 'loading', gain: null };
  el.addEventListener('loadeddata', () => {
    entry.status = 'ready';
    requestRedraw();
  });
  el.addEventListener('seeked', requestRedraw);
  el.addEventListener('error', () => {
    entry.status = 'error';
    requestRedraw();
  });
  entries.set(layer.id, entry);

  getVideoAssetUrl(layer.videoAssetId).then((url) => {
    if (entries.get(layer.id) !== entry) return;
    if (!url) {
      entry.status = 'missing';
      requestRedraw();
      return;
    }
    el.src = url;
  });
  return entry;
}

function disposeEntry(layerId: string) {
  const e = entries.get(layerId);
  if (!e) return;
  e.el.pause();
  e.el.removeAttribute('src');
  e.el.load();
  try {
    e.gain?.disconnect();
  } catch {
    /* already disconnected */
  }
  entries.delete(layerId);
}

/** Lazily routes the element's sound through Web Audio (only once per element). */
function ensureAudio(entry: VideoEntry): GainNode | null {
  if (entry.gain) return entry.gain;
  try {
    const ctx = getAudioContext();
    const source = ctx.createMediaElementSource(entry.el);
    const gain = ctx.createGain();
    source.connect(gain);
    gain.connect(ctx.destination);
    entry.gain = gain;
  } catch (err) {
    console.warn('Video audio routing failed:', err);
  }
  return entry.gain;
}

/** Position inside the source clip (seconds) for a timeline time. */
export function videoSourceTime(layer: Layer, time: number, mediaDuration?: number): number {
  const start = layer.startTime ?? 0;
  const speed = layer.videoSpeed ?? 1;
  const trim = layer.videoTrimStart ?? 0;
  const dur = mediaDuration || layer.videoDuration || 0;
  const elapsed = Math.max(0, time - start) * speed;
  if (dur <= 0) return trim + elapsed;
  if (layer.videoLoop) {
    const span = Math.max(0.05, dur - trim);
    return trim + (elapsed % span);
  }
  return Math.min(Math.max(0, dur - 0.04), trim + elapsed);
}

const isActiveAt = (layer: Layer, time: number) =>
  layer.visible && time >= (layer.startTime ?? 0) && time < (layer.endTime ?? Number.POSITIVE_INFINITY);

function applyVolume(layer: Layer, entry: VideoEntry) {
  const vol = layer.videoMuted ? 0 : Math.max(0, Math.min(1.5, (layer.videoVolume ?? 100) / 100));
  const gain = ensureAudio(entry);
  if (gain) gain.gain.value = vol;
  else entry.el.volume = Math.min(1, vol);
}

/**
 * Keeps every video element in step with the timeline. Call on each rendered frame.
 * @param playing whether the timeline is currently advancing in real time
 */
export function syncVideoLayers(layers: Layer[], time: number, playing: boolean) {
  const seen = new Set<string>();
  for (const layer of layers) {
    if (layer.type !== 'video') continue;
    seen.add(layer.id);
    const entry = getEntry(layer);
    if (!entry || entry.status === 'missing' || entry.status === 'error') continue;
    const el = entry.el;
    if (el.readyState < 1) continue; // metadata not loaded yet

    const target = videoSourceTime(layer, time, el.duration);
    const active = isActiveAt(layer, time);
    if (playing && active) {
      applyVolume(layer, entry);
      el.playbackRate = Math.max(0.25, Math.min(4, layer.videoSpeed ?? 1));
      if (el.paused) {
        if (Math.abs(el.currentTime - target) > 0.05) el.currentTime = target;
        el.play().catch((err: DOMException) => {
          // Autoplay with sound can be blocked until the user interacts: fall back to muted playback.
          if (err?.name === 'NotAllowedError') {
            el.muted = true;
            el.play().catch(() => undefined);
          }
        });
      } else if (Math.abs(el.currentTime - target) > 0.25) {
        el.currentTime = target;
      }
    } else {
      if (!el.paused) el.pause();
      if (active && !el.seeking && Math.abs(el.currentTime - target) > 1 / 60) el.currentTime = target;
    }
  }
  // Layers that were deleted (or belong to another composition) must not keep playing.
  entries.forEach((e, id) => {
    if (!seen.has(id) && !e.el.paused) e.el.pause();
  });
}

export function pauseAllVideos() {
  entries.forEach((e) => {
    if (!e.el.paused) e.el.pause();
  });
}

/**
 * Loads every video in `layers` and seeks it to its first frame, so an export starts with real frames.
 * Resolves after all are ready (or failed), at most `timeoutMs` per video.
 */
export async function prepareVideosForExport(layers: Layer[], startTime = 0, timeoutMs = 10000): Promise<void> {
  const videoLayers = layers.filter((l) => l.type === 'video' && l.videoAssetId);
  await Promise.all(
    videoLayers.map(
      (layer) =>
        new Promise<void>((resolve) => {
          const entry = getEntry(layer);
          if (!entry) return resolve();
          const el = entry.el;
          const timer = window.setTimeout(done, timeoutMs);
          function done() {
            window.clearTimeout(timer);
            el.removeEventListener('loadeddata', onReady);
            el.removeEventListener('seeked', done);
            el.removeEventListener('error', done);
            resolve();
          }
          function onReady() {
            const target = videoSourceTime(layer, startTime, el.duration);
            if (Math.abs(el.currentTime - target) > 0.02) {
              el.addEventListener('seeked', done, { once: true });
              el.currentTime = target;
            } else done();
          }
          el.addEventListener('error', done, { once: true });
          if (el.readyState >= 2) onReady();
          else el.addEventListener('loadeddata', onReady, { once: true });
        })
    )
  );
}

/**
 * Frame-exact export: pauses every video and seeks each one that is on screen at `time` to its exact
 * source frame, resolving once the new frames can be drawn. Clips whose frame is already right are skipped.
 */
export async function seekVideoLayersExact(layers: Layer[], time: number, timeoutMs = 5000): Promise<void> {
  const waits: Promise<void>[] = [];
  for (const layer of layers) {
    if (layer.type !== 'video') continue;
    const entry = getEntry(layer);
    if (!entry || entry.status === 'missing' || entry.status === 'error') continue;
    const el = entry.el;
    if (!el.paused) el.pause();
    if (el.readyState < 1 || !isActiveAt(layer, time)) continue;
    const target = videoSourceTime(layer, time, el.duration);
    if (Math.abs(el.currentTime - target) < 1e-4 && !el.seeking && el.readyState >= 2) continue;
    waits.push(
      new Promise<void>((resolve) => {
        const finish = () => {
          window.clearTimeout(timer);
          el.removeEventListener('seeked', onSeeked);
          el.removeEventListener('error', finish);
          resolve();
        };
        // a seek can land before the frame is decoded: wait for data too
        const onSeeked = () => {
          if (el.readyState >= 2) finish();
          else el.addEventListener('loadeddata', finish, { once: true });
        };
        const timer = window.setTimeout(finish, timeoutMs);
        el.addEventListener('seeked', onSeeked);
        el.addEventListener('error', finish, { once: true });
        el.currentTime = target;
      })
    );
  }
  if (waits.length) await Promise.all(waits);
}

/** Sends the sound of the given video layers to an extra destination (e.g. the export recorder). Returns an undo. */
export function connectVideoAudio(layers: Layer[], destination: AudioNode): () => void {
  const connected: GainNode[] = [];
  layers.forEach((l) => {
    if (l.type !== 'video' || l.videoMuted) return;
    const entry = getEntry(l);
    const gain = entry ? ensureAudio(entry) : null;
    if (gain) {
      gain.connect(destination);
      connected.push(gain);
    }
  });
  return () =>
    connected.forEach((g) => {
      try {
        g.disconnect(destination);
      } catch {
        /* already disconnected */
      }
    });
}

/** Reads a file's duration and dimensions; rejects if the browser cannot decode it. */
export function probeVideoFile(file: Blob): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement('video');
    el.preload = 'metadata';
    el.muted = true;
    const cleanup = () => {
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(url);
    };
    el.onloadedmetadata = () => {
      const result = {
        duration: Number.isFinite(el.duration) ? el.duration : 0,
        width: el.videoWidth || 1280,
        height: el.videoHeight || 720,
      };
      cleanup();
      resolve(result);
    };
    el.onerror = () => {
      cleanup();
      reject(new Error("This browser can't play that video format. Try MP4 (H.264) or WebM."));
    };
    el.src = url;
  });
}

/* ---------------- drawing ---------------- */

function drawPlaceholder(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number, label: string) {
  const hw = w / 2;
  const hh = h / 2;
  ctx.save();
  drawRoundedRect(ctx, -hw, -hh, w, h, radius);
  ctx.fillStyle = '#15151b';
  ctx.fill();
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
  ctx.stroke();
  ctx.setLineDash([]);
  // play triangle
  const s = Math.max(8, Math.min(w, h) * 0.12);
  ctx.beginPath();
  ctx.moveTo(-s * 0.6, -s - 8);
  ctx.lineTo(s * 0.9, -8);
  ctx.lineTo(-s * 0.6, s - 8);
  ctx.closePath();
  ctx.fillStyle = 'rgba(167, 139, 250, 0.8)';
  ctx.fill();
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `500 ${Math.max(9, Math.min(14, w / 22))}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(label, 0, s + 2, w - 16);
  ctx.restore();
}

/** Renders a video layer's current frame inside its box (cover / contain / fill), with rounded clip and border. */
export function renderVideoLayer(ctx: CanvasRenderingContext2D, layer: Layer, tr?: { scaleX: number; scaleY: number }) {
  const sx = tr ? tr.scaleX : 1;
  const sy = tr ? tr.scaleY : 1;
  const w = layer.width * Math.max(0.0001, Math.abs(sx));
  const h = layer.height * Math.max(0.0001, Math.abs(sy));
  const hw = w / 2;
  const hh = h / 2;
  const radius = layer.borderRadius || 0;

  const entry = getEntry(layer);
  const el = entry?.el;

  ctx.save();
  if (sx < 0 || sy < 0) ctx.scale(Math.sign(sx) || 1, Math.sign(sy) || 1);

  if (!entry || !el || el.readyState < 2 || !el.videoWidth) {
    const label =
      !layer.videoAssetId || entry?.status === 'missing'
        ? 'Video missing: re-import it in the Inspector'
        : entry?.status === 'error'
          ? "Can't decode this video"
          : 'Loading video…';
    drawPlaceholder(ctx, w, h, radius, label);
    ctx.restore();
    return;
  }

  const vw = el.videoWidth;
  const vh = el.videoHeight;
  const fit = layer.videoFit ?? 'cover';
  let dw = w;
  let dh = h;
  if (fit !== 'fill') {
    const scale = fit === 'cover' ? Math.max(w / vw, h / vh) : Math.min(w / vw, h / vh);
    dw = vw * scale;
    dh = vh * scale;
  }

  ctx.save();
  drawRoundedRect(ctx, -hw, -hh, w, h, radius);
  ctx.clip();
  ctx.drawImage(el, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  if (layer.borderWidth > 0 && layer.borderStyle !== 'none' && layer.stroke && layer.stroke !== 'transparent') {
    drawRoundedRect(ctx, -hw, -hh, w, h, radius);
    if (layer.borderStyle === 'dashed') ctx.setLineDash([layer.borderWidth * 3, layer.borderWidth * 2]);
    else if (layer.borderStyle === 'dotted') ctx.setLineDash([layer.borderWidth, layer.borderWidth * 1.5]);
    ctx.lineWidth = layer.borderWidth;
    ctx.strokeStyle = layer.stroke;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
