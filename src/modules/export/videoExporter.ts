import confetti from 'canvas-confetti';
import { Layer } from '@/types/motion';
import { renderSceneAtTime } from '../renderers/engine';
import { loadGoogleFont } from '../fonts/googleFonts';
import { getAudioContext, playSoundEffect, playCustomAudio } from '../audio/audioEngine';
import {
  syncVideoLayers,
  pauseAllVideos,
  prepareVideosForExport,
  connectVideoAudio,
  seekVideoLayersExact,
} from '../renderers/video';
import { WebmMuxer, buildOpusHead, type WebmVideoTrack } from './webmMuxer';
import { renderExportAudio, EXPORT_SAMPLE_RATE } from './offlineAudio';

/** Bitrate for a resolution and frame rate (higher for 120 FPS and 4K to avoid compression artifacts). */
function exportBitrate(width: number, height: number, fps: number): number {
  const isUltraRes = width >= 2500 || height >= 2500;
  const isHighFps = fps >= 120;
  return isUltraRes ? (isHighFps ? 28_000_000 : 16_000_000) : isHighFps ? 18_000_000 : 9_000_000;
}

interface ExactVideoConfig {
  config: VideoEncoderConfig;
  codecId: WebmVideoTrack['codecId'];
}

/** Picks a WebCodecs encoder this browser supports, or null to fall back to real-time capture. */
async function pickVideoEncoder(width: number, height: number, fps: number): Promise<ExactVideoConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const candidates: [string, WebmVideoTrack['codecId']][] = [
    ['vp09.00.51.08', 'V_VP9'],
    ['vp09.00.61.08', 'V_VP9'],
    ['vp09.00.41.08', 'V_VP9'],
    ['vp8', 'V_VP8'],
  ];
  for (const [codec, codecId] of candidates) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: exportBitrate(width, height, fps),
      framerate: fps,
      latencyMode: 'quality',
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) return { config, codecId };
    } catch {
      /* try the next codec */
    }
  }
  return null;
}

/** Lets the page paint and handle input between frames (MessageChannel is not throttled in background tabs). */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => resolve();
    ch.port2.postMessage(null);
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // give the download a moment to start before the URL goes away
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function celebrate() {
  try {
    confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
  } catch {
    // ignore
  }
}

export interface ExporterOptions {
  canvas: HTMLCanvasElement;
  layers: Layer[];
  duration: number; // in seconds
  canvasBg: string;
  fps?: number;
  onProgress: (progress: number, currentSec: number, totalSec: number, fps: number) => void;
  onComplete: () => void;
  onError: (err: Error) => void;
}

export class VideoExporter {
  private isCancelled = false;
  private recorder: MediaRecorder | null = null;
  /** stops video playback and detaches video sound from the recording */
  private releaseVideo: () => void = () => {};

  public cancel() {
    this.isCancelled = true;
    this.releaseVideo();
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch (e) {
        console.warn('Recorder stop error during cancel:', e);
      }
    }
  }

  public async exportVideo(opts: ExporterOptions): Promise<void> {
    this.isCancelled = false;
    const { canvas, layers, duration, canvasBg, fps = 60, onProgress, onComplete, onError } = opts;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onError(new Error('Canvas 2D context not available'));
      return;
    }

    try {
      // Ensure all Google Fonts used by text layers are loaded before rendering frames
      const textLayers = layers.filter((l) => l.type === 'text' && l.fontFamily);
      await Promise.all(textLayers.map((l) => loadGoogleFont(l.fontFamily!)));
      if (typeof document !== 'undefined' && 'fonts' in document) {
        await document.fonts.ready;
      }
      // Load video clips and park them on their first frame before recording starts
      await prepareVideosForExport(layers, 0);
      if (this.isCancelled) return;

      // Preferred: render and encode every frame at its exact timestamp (WebCodecs), independent of machine speed
      const exact = await pickVideoEncoder(canvas.width, canvas.height, fps);
      if (exact) {
        await this.exportFrameExact(opts, exact);
        return;
      }

      // Fallback for browsers without WebCodecs: record the canvas in real time
      // 1. Detect supported MIME type
      let mimeType = 'video/webm;codecs=vp9';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm;codecs=vp8';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/mp4';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = ''; // Let browser pick default
      }

      const stream = canvas.captureStream(fps);

      // Connect Web Audio if audio layers exist
      const audioLayers = layers.filter((l) => l.type === 'audio' && l.visible && !l.audioMuted);
      const hasVideoSound = layers.some((l) => l.type === 'video' && l.visible && !l.videoMuted);
      let mediaStreamDest: MediaStreamAudioDestinationNode | null = null;
      if ((audioLayers.length > 0 || hasVideoSound) && typeof window !== 'undefined') {
        try {
          const audioCtx = getAudioContext();
          mediaStreamDest = audioCtx.createMediaStreamDestination();
          const audioTracks = mediaStreamDest.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            stream.addTrack(audioTracks[0]);
          }
          if (hasVideoSound) {
            const detach = connectVideoAudio(layers, mediaStreamDest);
            this.releaseVideo = () => {
              pauseAllVideos();
              detach();
              this.releaseVideo = () => {};
            };
          }
        } catch (e) {
          console.warn('Audio track stream addition error:', e);
        }
      }

      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond: exportBitrate(canvas.width, canvas.height, fps),
      };
      if (mimeType) {
        recorderOptions.mimeType = mimeType;
      }

      this.recorder = new MediaRecorder(stream, recorderOptions);
      const chunks: Blob[] = [];

      this.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      this.recorder.onstop = () => {
        this.releaseVideo();
        pauseAllVideos();
        if (this.isCancelled) return;
        const blobType = this.recorder?.mimeType || 'video/webm';
        const ext = blobType.includes('mp4') ? 'mp4' : 'webm';
        downloadBlob(new Blob(chunks, { type: blobType }), `MotionFX_${fps}fps_${Date.now()}.${ext}`);
        celebrate();
        onComplete();
      };

      const frameIntervalMs = 1000 / fps;
      const renderOpts = {
        canvasBg,
        showGuides: false,
        selectedLayerId: null,
        hideSelectionGizmo: true,
      };

      // The timeline follows the real-time clock, the same clock that MediaRecorder stamps frames with
      // and that <video> elements play on. Counting frames instead lets the timeline fall behind whenever a
      // frame takes longer than 1/fps, and video clips then drift and keep seeking back (visible stutter).
      let clockStart = 0;
      let pausedAt = 0;
      const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const elapsedSec = () => ((pausedAt || now()) - clockStart) / 1000;

      // Hidden tabs stop requestAnimationFrame: pause the recording, the clock, videos and sound until visible again.
      const onVisibilityChange = () => {
        if (this.isCancelled || !this.recorder) return;
        if (document.hidden && !pausedAt) {
          pausedAt = now();
          if (this.recorder.state === 'recording') this.recorder.pause();
          pauseAllVideos();
          if (mediaStreamDest) (mediaStreamDest.context as AudioContext).suspend().catch(() => undefined);
        } else if (!document.hidden && pausedAt) {
          clockStart += now() - pausedAt;
          pausedAt = 0;
          if (mediaStreamDest) (mediaStreamDest.context as AudioContext).resume().catch(() => undefined);
          if (this.recorder.state === 'paused') this.recorder.resume();
          scheduleNext();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      const prevRelease = this.releaseVideo;
      this.releaseVideo = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        prevRelease();
        this.releaseVideo = () => {};
      };

      let rafId = 0;
      const scheduleNext = () => {
        if (this.isCancelled || pausedAt) return;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(renderNextFrame);
      };

      const triggeredAudioSet = new Set<string>();
      let lastFrameTime = -1;

      const renderNextFrame = () => {
        if (this.isCancelled || pausedAt) return;

        const elapsed = elapsedSec();
        if (elapsed >= duration) {
          finish();
          return;
        }
        // Snap to the export frame grid, and skip display refreshes that fall inside an already-rendered frame
        const frameTime = Math.floor(elapsed * fps) / fps;
        if (frameTime === lastFrameTime) {
          scheduleNext();
          return;
        }
        lastFrameTime = frameTime;
        const pct = Math.min(99, Math.round((elapsed / duration) * 100));
        onProgress(pct, frameTime, duration, fps);

        // Play audio into mediaStreamDest if layer start time is reached
        if (mediaStreamDest) {
          audioLayers.forEach((al) => {
            const st = al.startTime ?? 0;
            if (frameTime >= st && !triggeredAudioSet.has(al.id)) {
              triggeredAudioSet.add(al.id);
              const vol = typeof al.audioVolume === 'number' ? al.audioVolume : 80;
              const pitch = typeof al.audioPitch === 'number' ? al.audioPitch : 1.0;
              if (al.audioType === 'custom' && al.audioCustomUrl) {
                playCustomAudio(al.audioCustomUrl, vol, pitch, 0, Boolean(al.audioLoop), mediaStreamDest!);
              } else {
                playSoundEffect(
                  al.soundEffect || 'whoosh',
                  vol,
                  pitch,
                  mediaStreamDest!,
                  Math.max(0.1, (al.endTime ?? duration) - (al.startTime ?? 0))
                );
              }
            }
          });
        }

        // Video clips play in real time on the same clock as the timeline (drift is corrected each frame)
        syncVideoLayers(layers, frameTime, true);

        // captureStream(fps) picks up the repainted canvas on its own
        renderSceneAtTime(ctx, canvas.width, canvas.height, layers, frameTime, duration, renderOpts);

        scheduleNext();
      };

      const finish = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        pauseAllVideos();
        renderSceneAtTime(ctx, canvas.width, canvas.height, layers, duration, duration, renderOpts);
        onProgress(100, duration, duration, fps);

        // Allow recorder buffer to flush trailing frames
        setTimeout(() => {
          if (this.recorder && this.recorder.state !== 'inactive') {
            this.recorder.stop();
          }
        }, Math.max(250, Math.round(frameIntervalMs * 4)));
      };

      this.recorder.start();
      clockStart = now();
      if (document.hidden) onVisibilityChange();
      renderNextFrame();
    } catch (err: unknown) {
      this.releaseVideo();
      pauseAllVideos();
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  /**
   * Renders frame i at exactly i / fps, waits for video clips to show that exact frame, and encodes it with
   * the timestamp i / fps. The file always has duration × fps evenly spaced frames, however long rendering takes.
   */
  private async exportFrameExact(opts: ExporterOptions, exact: ExactVideoConfig): Promise<void> {
    const { canvas, layers, duration, canvasBg, fps = 60, onProgress, onComplete } = opts;
    const width = exact.config.width;
    const height = exact.config.height;

    // A private canvas: nothing else can paint into the export while it renders
    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = width;
    frameCanvas.height = height;
    const ctx = frameCanvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    const renderOpts = { canvasBg, showGuides: false, selectedLayerId: null, hideSelectionGizmo: true };

    const totalFrames = Math.max(1, Math.round(duration * fps));
    const outDuration = totalFrames / fps;
    const frameUs = 1e6 / fps;
    onProgress(0, 0, duration, fps);

    // ---- Soundtrack: mixed offline, then encoded to Opus ----
    let audioTrack: ConstructorParameters<typeof WebmMuxer>[1] = null;
    const audioChunks: EncodedAudioChunk[] = [];
    const mix = await renderExportAudio(layers, outDuration).catch((err) => {
      console.warn('Export: soundtrack could not be rendered', err);
      return null;
    });
    if (this.isCancelled) return;
    if (mix && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
      const audioConfig: AudioEncoderConfig = {
        codec: 'opus',
        sampleRate: EXPORT_SAMPLE_RATE,
        numberOfChannels: 2,
        bitrate: 192_000,
      };
      const support = await AudioEncoder.isConfigSupported(audioConfig).catch(() => null);
      if (support?.supported) {
        let description: Uint8Array | null = null;
        let audioError: unknown = null;
        const audioEncoder = new AudioEncoder({
          output: (chunk, meta) => {
            audioChunks.push(chunk);
            const desc = meta?.decoderConfig?.description;
            if (desc && !description) {
              description = ArrayBuffer.isView(desc)
                ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength).slice()
                : new Uint8Array(desc).slice();
            }
          },
          error: (e) => {
            audioError = e;
          },
        });
        audioEncoder.configure(audioConfig);
        const left = mix.getChannelData(0);
        const right = mix.numberOfChannels > 1 ? mix.getChannelData(1) : left;
        const block = EXPORT_SAMPLE_RATE; // one second per AudioData
        for (let s = 0; s < mix.length; s += block) {
          const n = Math.min(block, mix.length - s);
          const planar = new Float32Array(n * 2);
          planar.set(left.subarray(s, s + n), 0);
          planar.set(right.subarray(s, s + n), n);
          const data = new AudioData({
            format: 'f32-planar',
            sampleRate: EXPORT_SAMPLE_RATE,
            numberOfFrames: n,
            numberOfChannels: 2,
            timestamp: Math.round((s / EXPORT_SAMPLE_RATE) * 1e6),
            data: planar,
          });
          audioEncoder.encode(data);
          data.close();
        }
        await audioEncoder.flush();
        audioEncoder.close();
        if (audioError) {
          console.warn('Export: audio encoding failed, exporting without sound', audioError);
          audioChunks.length = 0;
        } else {
          const head: Uint8Array =
            description && (description as Uint8Array).length >= 19
              ? description
              : buildOpusHead(2, EXPORT_SAMPLE_RATE);
          const preSkip = new DataView(head.buffer, head.byteOffset, head.byteLength).getUint16(10, true);
          audioTrack = {
            codecId: 'A_OPUS',
            sampleRate: EXPORT_SAMPLE_RATE,
            channels: 2,
            codecPrivate: head,
            codecDelayNs: (preSkip / 48000) * 1e9,
          };
        }
      } else {
        console.warn('Export: this browser cannot encode Opus audio, exporting without sound');
      }
    }
    if (this.isCancelled) return;

    // ---- Picture: one exact frame at a time ----
    const muxer = new WebmMuxer({ codecId: exact.codecId, width, height, frameRate: fps }, audioTrack);
    audioChunks.forEach((c) => muxer.addAudioChunk(c));
    let videoError: unknown = null;
    const encoder = new VideoEncoder({
      output: (chunk) => muxer.addVideoChunk(chunk),
      error: (e) => {
        videoError = e;
      },
    });
    encoder.configure(exact.config);
    const keyframeEvery = Math.max(1, Math.round(fps * 2));
    const waitForEncoder = () =>
      new Promise<void>((resolve) => {
        const done = () => {
          encoder.removeEventListener('dequeue', done);
          resolve();
        };
        encoder.addEventListener('dequeue', done);
        setTimeout(done, 50); // in case 'dequeue' is not supported
      });

    let lastProgress = 0;
    let lastYield = performance.now();
    try {
      for (let i = 0; i < totalFrames; i++) {
        if (this.isCancelled) return;
        if (videoError) throw videoError;
        const t = i / fps;

        await seekVideoLayersExact(layers, t);
        renderSceneAtTime(ctx, width, height, layers, t, duration, renderOpts);

        const frame = new VideoFrame(frameCanvas, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
        encoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
        frame.close();
        while (encoder.encodeQueueSize > 6) await waitForEncoder();

        const now = performance.now();
        if (now - lastProgress > 100) {
          lastProgress = now;
          onProgress(Math.min(99, Math.round(((i + 1) / totalFrames) * 100)), t, duration, fps);
        }
        if (now - lastYield > 30) {
          await yieldToBrowser();
          lastYield = performance.now();
        }
      }

      await encoder.flush();
      if (videoError) throw videoError;
    } finally {
      if (encoder.state !== 'closed') encoder.close();
      pauseAllVideos();
    }
    if (this.isCancelled) return;

    onProgress(100, duration, duration, fps);
    const blob = muxer.finalize(outDuration);
    downloadBlob(blob, `MotionFX_${fps}fps_${Date.now()}.webm`);
    celebrate();
    onComplete();
    // the editor canvas was left alone; nothing to restore
    void canvas;
  }
}
