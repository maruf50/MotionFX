import confetti from 'canvas-confetti';
import { Layer } from '@/types/motion';
import { renderSceneAtTime } from '../renderers/engine';
import { loadGoogleFont } from '../fonts/googleFonts';
import { getAudioContext, playSoundEffect, playCustomAudio } from '../audio/audioEngine';
import { syncVideoLayers, pauseAllVideos, prepareVideosForExport, connectVideoAudio } from '../renderers/video';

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
        await (document as any).fonts.ready;
      }
      // Load video clips and park them on their first frame before recording starts
      await prepareVideosForExport(layers, 0);
      if (this.isCancelled) return;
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

      const isUltraRes = canvas.width >= 2500 || canvas.height >= 2500;
      const isHighFps = fps >= 120;
      // Scale bitrate for 120 FPS and 4K ultra-resolutions to prevent compression artifacts
      const bitrate = isUltraRes
        ? (isHighFps ? 28000000 : 16000000) // 28 Mbps for 120fps UHD, 16 Mbps for 60fps UHD
        : (isHighFps ? 18000000 : 9000000);  // 18 Mbps for 120fps FHD, 9 Mbps for 60fps FHD

      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond: bitrate,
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
        const blob = new Blob(chunks, { type: blobType });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `MotionFX_${fps}fps_${Date.now()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        // Confetti celebration
        try {
          confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
          });
        } catch {
          // ignore
        }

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
}
