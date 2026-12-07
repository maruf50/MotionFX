/* ==========================================================================
   Minimal WebM (Matroska) muxer for WebCodecs output.

   Collects encoded chunks in memory and writes one finished file at the end,
   so every size is known up front: the file carries its real duration and a
   seek index (Cues), and frames keep the exact timestamps they were encoded with.
   ========================================================================== */

type Bytes = Uint8Array;

const ID = {
  EBML: [0x1a, 0x45, 0xdf, 0xa3],
  EBMLVersion: [0x42, 0x86],
  EBMLReadVersion: [0x42, 0xf7],
  EBMLMaxIDLength: [0x42, 0xf2],
  EBMLMaxSizeLength: [0x42, 0xf3],
  DocType: [0x42, 0x82],
  DocTypeVersion: [0x42, 0x87],
  DocTypeReadVersion: [0x42, 0x85],
  Segment: [0x18, 0x53, 0x80, 0x67],
  SeekHead: [0x11, 0x4d, 0x9b, 0x74],
  Seek: [0x4d, 0xbb],
  SeekID: [0x53, 0xab],
  SeekPosition: [0x53, 0xac],
  Info: [0x15, 0x49, 0xa9, 0x66],
  TimecodeScale: [0x2a, 0xd7, 0xb1],
  Duration: [0x44, 0x89],
  MuxingApp: [0x4d, 0x80],
  WritingApp: [0x57, 0x41],
  Tracks: [0x16, 0x54, 0xae, 0x6b],
  TrackEntry: [0xae],
  TrackNumber: [0xd7],
  TrackUID: [0x73, 0xc5],
  TrackType: [0x83],
  FlagLacing: [0x9c],
  CodecID: [0x86],
  CodecPrivate: [0x63, 0xa2],
  CodecDelay: [0x56, 0xaa],
  SeekPreRoll: [0x56, 0xbb],
  DefaultDuration: [0x23, 0xe3, 0x83],
  Video: [0xe0],
  PixelWidth: [0xb0],
  PixelHeight: [0xba],
  Audio: [0xe1],
  SamplingFrequency: [0xb5],
  Channels: [0x9f],
  Cluster: [0x1f, 0x43, 0xb6, 0x75],
  Timecode: [0xe7],
  SimpleBlock: [0xa3],
  Cues: [0x1c, 0x53, 0xbb, 0x6b],
  CuePoint: [0xbb],
  CueTime: [0xb3],
  CueTrackPositions: [0xb7],
  CueTrack: [0xf7],
  CueClusterPosition: [0xf1],
};

const textEncoder = new TextEncoder();

function concat(parts: Bytes[]): Bytes {
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** EBML variable-length size, in the fewest bytes that fit. */
function vintSize(n: number): Bytes {
  for (let len = 1; len <= 8; len++) {
    // all-ones is reserved for "unknown size"
    if (n < 2 ** (7 * len) - 1) {
      const out = new Uint8Array(len);
      let v = n;
      for (let i = len - 1; i >= 0; i--) {
        out[i] = v % 256;
        v = Math.floor(v / 256);
      }
      out[0] |= 1 << (8 - len);
      return out;
    }
  }
  throw new Error('EBML element too large');
}

function uintBytes(n: number, fixedLen?: number): Bytes {
  let len = fixedLen ?? 1;
  if (!fixedLen) while (n >= 2 ** (8 * len)) len++;
  const out = new Uint8Array(len);
  let v = n;
  for (let i = len - 1; i >= 0; i--) {
    out[i] = v % 256;
    v = Math.floor(v / 256);
  }
  return out;
}

const el = (id: number[], data: Bytes): Bytes => concat([Uint8Array.from(id), vintSize(data.length), data]);
const master = (id: number[], children: Bytes[]) => el(id, concat(children));
const uint = (id: number[], n: number, fixedLen?: number) => el(id, uintBytes(n, fixedLen));
const str = (id: number[], s: string) => el(id, textEncoder.encode(s));
function float64(id: number[], n: number) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, n);
  return el(id, b);
}

export interface WebmVideoTrack {
  codecId: 'V_VP9' | 'V_VP8' | 'V_AV1';
  width: number;
  height: number;
  frameRate: number;
}

export interface WebmAudioTrack {
  codecId: 'A_OPUS';
  sampleRate: number;
  channels: number;
  codecPrivate: Bytes;
  /** encoder delay in nanoseconds (Opus pre-skip) */
  codecDelayNs: number;
}

interface Block {
  track: number;
  timeMs: number;
  key: boolean;
  data: Bytes;
}

const VIDEO_TRACK = 1;
const AUDIO_TRACK = 2;

export class WebmMuxer {
  private blocks: Block[] = [];

  constructor(
    private video: WebmVideoTrack,
    private audio: WebmAudioTrack | null
  ) {}

  addVideoChunk(chunk: EncodedVideoChunk) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    this.blocks.push({ track: VIDEO_TRACK, timeMs: chunk.timestamp / 1000, key: chunk.type === 'key', data });
  }

  addAudioChunk(chunk: EncodedAudioChunk) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    this.blocks.push({ track: AUDIO_TRACK, timeMs: chunk.timestamp / 1000, key: true, data });
  }

  /** Builds the file. `durationSec` is written into the header so players show the real length. */
  finalize(durationSec: number): Blob {
    // Stable sort by time; on ties video goes first so each cluster opens with its keyframe
    const blocks = this.blocks
      .map((b, i) => ({ b, i }))
      .sort((x, y) => x.b.timeMs - y.b.timeMs || x.b.track - y.b.track || x.i - y.i)
      .map((x) => x.b);
    this.blocks = [];

    const info = master(ID.Info, [
      uint(ID.TimecodeScale, 1_000_000), // timestamps in milliseconds
      float64(ID.Duration, durationSec * 1000),
      str(ID.MuxingApp, 'MotionFX'),
      str(ID.WritingApp, 'MotionFX'),
    ]);

    const trackEntries: Bytes[] = [
      master(ID.TrackEntry, [
        uint(ID.TrackNumber, VIDEO_TRACK),
        uint(ID.TrackUID, VIDEO_TRACK),
        uint(ID.TrackType, 1),
        uint(ID.FlagLacing, 0),
        str(ID.CodecID, this.video.codecId),
        uint(ID.DefaultDuration, Math.round(1e9 / this.video.frameRate)),
        master(ID.Video, [uint(ID.PixelWidth, this.video.width), uint(ID.PixelHeight, this.video.height)]),
      ]),
    ];
    if (this.audio) {
      trackEntries.push(
        master(ID.TrackEntry, [
          uint(ID.TrackNumber, AUDIO_TRACK),
          uint(ID.TrackUID, AUDIO_TRACK),
          uint(ID.TrackType, 2),
          uint(ID.FlagLacing, 0),
          str(ID.CodecID, this.audio.codecId),
          el(ID.CodecPrivate, this.audio.codecPrivate),
          uint(ID.CodecDelay, Math.round(this.audio.codecDelayNs)),
          uint(ID.SeekPreRoll, 80_000_000),
          master(ID.Audio, [float64(ID.SamplingFrequency, this.audio.sampleRate), uint(ID.Channels, this.audio.channels)]),
        ])
      );
    }
    const tracks = master(ID.Tracks, trackEntries);

    // Clusters: a new one at every video keyframe, and before relative timecodes would overflow int16
    const clusters: Bytes[] = [];
    const clusterTimes: number[] = [];
    let current: Bytes[] = [];
    let clusterStart = 0;
    const flush = () => {
      if (!current.length) return;
      clusters.push(master(ID.Cluster, [uint(ID.Timecode, clusterStart), ...current]));
      clusterTimes.push(clusterStart);
      current = [];
    };
    for (const b of blocks) {
      const t = Math.max(0, Math.round(b.timeMs));
      const startNew =
        !current.length || (b.track === VIDEO_TRACK && b.key) || t - clusterStart > 30_000;
      if (startNew) {
        flush();
        clusterStart = t;
      }
      const header = new Uint8Array(4);
      header[0] = 0x80 | b.track; // track number as a 1-byte vint
      new DataView(header.buffer).setInt16(1, t - clusterStart);
      header[3] = b.key ? 0x80 : 0x00;
      current.push(el(ID.SimpleBlock, concat([header, b.data])));
    }
    flush();

    // Layout inside the Segment: SeekHead, Info, Tracks, Clusters, Cues.
    // Positions use fixed 8-byte integers so the SeekHead size does not depend on the values it holds.
    const seekEntry = (id: number[], pos: number) =>
      master(ID.Seek, [el(ID.SeekID, Uint8Array.from(id)), uint(ID.SeekPosition, pos, 8)]);
    const seekHeadSize = master(ID.SeekHead, [seekEntry(ID.Info, 0), seekEntry(ID.Tracks, 0), seekEntry(ID.Cues, 0)]).length;

    const infoPos = seekHeadSize;
    const tracksPos = infoPos + info.length;
    let pos = tracksPos + tracks.length;
    const clusterPositions = clusters.map((c) => {
      const p = pos;
      pos += c.length;
      return p;
    });
    const cuesPos = pos;

    const cues = master(
      ID.Cues,
      clusterPositions.map((p, i) =>
        master(ID.CuePoint, [
          uint(ID.CueTime, clusterTimes[i]),
          master(ID.CueTrackPositions, [uint(ID.CueTrack, VIDEO_TRACK), uint(ID.CueClusterPosition, p, 8)]),
        ])
      )
    );
    const seekHead = master(ID.SeekHead, [
      seekEntry(ID.Info, infoPos),
      seekEntry(ID.Tracks, tracksPos),
      seekEntry(ID.Cues, cuesPos),
    ]);

    const ebmlHeader = master(ID.EBML, [
      uint(ID.EBMLVersion, 1),
      uint(ID.EBMLReadVersion, 1),
      uint(ID.EBMLMaxIDLength, 4),
      uint(ID.EBMLMaxSizeLength, 8),
      str(ID.DocType, 'webm'),
      uint(ID.DocTypeVersion, 4),
      uint(ID.DocTypeReadVersion, 2),
    ]);

    const segmentBody: Bytes[] = [seekHead, info, tracks, ...clusters, cues];
    let segmentSize = 0;
    for (const p of segmentBody) segmentSize += p.length;
    const segmentHeader = concat([Uint8Array.from(ID.Segment), vintSize(segmentSize)]);

    return new Blob([ebmlHeader, segmentHeader, ...segmentBody] as BlobPart[], { type: 'video/webm' });
  }
}

/** Opus identification header (RFC 7845), used as the WebM CodecPrivate when the encoder gives none. */
export function buildOpusHead(channels: number, sampleRate: number, preSkip = 312): Uint8Array {
  const b = new Uint8Array(19);
  b.set(textEncoder.encode('OpusHead'), 0);
  const v = new DataView(b.buffer);
  v.setUint8(8, 1); // version
  v.setUint8(9, channels);
  v.setUint16(10, preSkip, true);
  v.setUint32(12, sampleRate, true);
  v.setInt16(16, 0, true); // output gain
  v.setUint8(18, 0); // channel mapping family
  return b;
}
