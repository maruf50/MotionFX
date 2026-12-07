/* ==========================================================================
   Minimal MP4 (ISO BMFF) muxer for WebCodecs output: H.264 video plus
   AAC or Opus audio.

   Like the WebM muxer it keeps every encoded chunk in memory and writes one
   finished file at the end, with the index (moov) before the media data, so
   the file starts playing right away and players show its real duration.
   ========================================================================== */

type Bytes = Uint8Array;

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

const u8 = (n: number) => Uint8Array.of(n & 0xff);
const u16 = (n: number) => Uint8Array.of((n >>> 8) & 0xff, n & 0xff);
const u32 = (n: number) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
};
const u64 = (n: number) => {
  const b = new Uint8Array(8);
  const v = new DataView(b.buffer);
  v.setUint32(0, Math.floor(n / 2 ** 32));
  v.setUint32(4, n >>> 0);
  return b;
};
const fourcc = (s: string) => textEncoder.encode(s);
const zeros = (n: number) => new Uint8Array(n);

function box(type: string, ...children: Bytes[]): Bytes {
  const body = concat(children);
  return concat([u32(8 + body.length), fourcc(type), body]);
}
/** Full box: version + 24-bit flags before the payload. */
function fullBox(type: string, version: number, flags: number, ...children: Bytes[]): Bytes {
  return box(type, u8(version), u8(flags >> 16), u8(flags >> 8), u8(flags), ...children);
}

// identity transform matrix used by mvhd / tkhd
const MATRIX = concat([
  u32(0x00010000), u32(0), u32(0),
  u32(0), u32(0x00010000), u32(0),
  u32(0), u32(0), u32(0x40000000),
]);

export interface Mp4VideoTrack {
  width: number;
  height: number;
  /** avcC record (AVCDecoderConfigurationRecord) from the encoder's decoderConfig.description */
  avcC: Bytes;
}

export interface Mp4AudioTrack {
  codec: 'aac' | 'opus';
  sampleRate: number;
  channels: number;
  /** AAC: AudioSpecificConfig. Opus: OpusHead (converted to a dOps box). */
  description: Bytes;
}

interface Sample {
  data: Bytes;
  timeUs: number;
  durationUs: number;
  key: boolean;
}

const VIDEO_TIMESCALE = 90_000;
const MOVIE_TIMESCALE = 1_000;

export class Mp4Muxer {
  private video: Sample[] = [];
  private audio: Sample[] = [];

  constructor(
    private videoTrack: Mp4VideoTrack | null,
    private audioTrack: Mp4AudioTrack | null
  ) {}

  setVideoTrack(track: Mp4VideoTrack) {
    this.videoTrack = track;
  }

  setAudioTrack(track: Mp4AudioTrack | null) {
    this.audioTrack = track;
  }

  addVideoChunk(chunk: EncodedVideoChunk) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    this.video.push({ data, timeUs: chunk.timestamp, durationUs: chunk.duration ?? 0, key: chunk.type === 'key' });
  }

  addAudioChunk(chunk: EncodedAudioChunk) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    this.audio.push({ data, timeUs: chunk.timestamp, durationUs: chunk.duration ?? 0, key: true });
  }

  finalize(durationSec: number): Blob {
    if (!this.videoTrack) throw new Error('MP4 export: the video encoder gave no H.264 configuration');
    const video = [...this.video].sort((a, b) => a.timeUs - b.timeUs);
    const audio = this.audioTrack ? [...this.audio].sort((a, b) => a.timeUs - b.timeUs) : [];
    this.video = [];
    this.audio = [];

    // Interleave samples by time in mdat (one sample per chunk keeps the index simple)
    type Placed = { track: 0 | 1; sample: Sample };
    const order: Placed[] = [
      ...video.map((sample) => ({ track: 0 as const, sample })),
      ...audio.map((sample) => ({ track: 1 as const, sample })),
    ].sort((a, b) => a.sample.timeUs - b.sample.timeUs || a.track - b.track);
    let mdatPayload = 0;
    for (const p of order) mdatPayload += p.sample.data.length;
    // Offsets past 4 GiB need 64-bit fields; decided up front (with headroom for the index) so both passes agree
    const use64 = mdatPayload + 64 * 1024 * 1024 > 0xffffffff;
    const mdatHeader = use64 ? 16 : 8;

    const ftyp = box('ftyp', fourcc('isom'), u32(0x200), fourcc('isom'), fourcc('iso2'), fourcc('avc1'), fourcc('mp41'));

    // The moov size does not depend on the offset values (fixed-width fields), so build it once with
    // placeholder offsets to measure it, then again with the real ones.
    const build = (mdatStart: number) => {
      const videoOffsets: number[] = [];
      const audioOffsets: number[] = [];
      let pos = mdatStart + mdatHeader;
      for (const p of order) {
        (p.track === 0 ? videoOffsets : audioOffsets).push(pos);
        pos += p.sample.data.length;
      }
      const traks = [this.videoTrak(video, videoOffsets, durationSec, use64)];
      if (this.audioTrack && audio.length) traks.push(this.audioTrak(audio, audioOffsets, durationSec, use64));
      const mvhd = fullBox(
        'mvhd', 0, 0,
        u32(0), u32(0), u32(MOVIE_TIMESCALE), u32(Math.round(durationSec * MOVIE_TIMESCALE)),
        u32(0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(traks.length + 1)
      );
      return box('moov', mvhd, ...traks);
    };
    const moovSize = build(0).length;
    const moov = build(ftyp.length + moovSize);

    const mdatHead =
      mdatHeader === 16
        ? concat([u32(1), fourcc('mdat'), u64(mdatPayload + 16)])
        : concat([u32(mdatPayload + 8), fourcc('mdat')]);

    return new Blob([ftyp, moov, mdatHead, ...order.map((p) => p.sample.data)] as BlobPart[], { type: 'video/mp4' });
  }

  private videoTrak(samples: Sample[], offsets: number[], durationSec: number, use64: boolean): Bytes {
    const t = this.videoTrack!;
    const { stts, total } = timeToSample(samples, VIDEO_TIMESCALE, durationSec);
    const sync = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);

    const avc1 = box(
      'avc1',
      zeros(6), u16(1), // reserved, data_reference_index
      zeros(16), // pre_defined / reserved
      u16(t.width), u16(t.height),
      u32(0x00480000), u32(0x00480000), // 72 dpi
      u32(0), u16(1), // reserved, frame_count
      zeros(32), // compressorname
      u16(0x0018), u16(0xffff), // depth, pre_defined
      box('avcC', t.avcC)
    );
    const stbl = box(
      'stbl',
      fullBox('stsd', 0, 0, u32(1), avc1),
      stts,
      fullBox('stss', 0, 0, u32(sync.length), ...sync.map(u32)),
      sampleTables(samples, offsets, use64)
    );
    const minf = box(
      'minf',
      fullBox('vmhd', 0, 1, zeros(8)),
      dinf(),
      stbl
    );
    return trak(1, durationSec, VIDEO_TIMESCALE, total, 'vide', 'VideoHandler', t.width, t.height, 0, minf);
  }

  private audioTrak(samples: Sample[], offsets: number[], durationSec: number, use64: boolean): Bytes {
    const a = this.audioTrack!;
    const { stts, total } = timeToSample(samples, a.sampleRate, durationSec);

    const entryHeader = [
      zeros(6), u16(1), // reserved, data_reference_index
      zeros(8), // version / revision / vendor
      u16(a.channels), u16(16), // channelcount, samplesize
      zeros(4), // pre_defined, reserved
      u32(Math.round(a.sampleRate) * 65536), // samplerate 16.16
    ];
    const entry =
      a.codec === 'aac'
        ? box('mp4a', ...entryHeader, esds(a.description))
        : box('Opus', ...entryHeader, dOps(a.description, a.channels, a.sampleRate));

    const stbl = box('stbl', fullBox('stsd', 0, 0, u32(1), entry), stts, sampleTables(samples, offsets, use64));
    const minf = box('minf', fullBox('smhd', 0, 0, zeros(4)), dinf(), stbl);
    return trak(2, durationSec, a.sampleRate, total, 'soun', 'SoundHandler', 0, 0, 0x0100, minf);
  }
}

function trak(
  id: number,
  durationSec: number,
  timescale: number,
  mediaDuration: number,
  handler: 'vide' | 'soun',
  name: string,
  width: number,
  height: number,
  volume: number,
  minf: Bytes
): Bytes {
  const tkhd = fullBox(
    'tkhd', 0, 0x3, // enabled, in movie
    u32(0), u32(0), u32(id), u32(0), u32(Math.round(durationSec * MOVIE_TIMESCALE)),
    zeros(8), u16(0), u16(0), u16(volume), u16(0), MATRIX,
    u32(width * 65536), u32(height * 65536)
  );
  const mdhd = fullBox('mdhd', 0, 0, u32(0), u32(0), u32(timescale), u32(mediaDuration), u16(0x55c4), u16(0)); // 'und'
  const hdlr = fullBox('hdlr', 0, 0, u32(0), fourcc(handler), zeros(12), textEncoder.encode(name), u8(0));
  return box('trak', tkhd, box('mdia', mdhd, hdlr, minf));
}

function dinf(): Bytes {
  return box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1)));
}

/** stts from the samples' timestamps, so the durations add up exactly; the last sample runs to the end. */
function timeToSample(samples: Sample[], timescale: number, durationSec: number) {
  const ticks = samples.map((s) => Math.round((s.timeUs / 1e6) * timescale));
  const deltas: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    if (i + 1 < samples.length) deltas.push(Math.max(0, ticks[i + 1] - ticks[i]));
    else {
      const byDuration = Math.round((samples[i].durationUs / 1e6) * timescale);
      const toEnd = Math.round(durationSec * timescale) - ticks[i];
      deltas.push(Math.max(1, byDuration || toEnd));
    }
  }
  const runs: [number, number][] = [];
  for (const d of deltas) {
    const last = runs[runs.length - 1];
    if (last && last[1] === d) last[0]++;
    else runs.push([1, d]);
  }
  const total = deltas.reduce((a, b) => a + b, 0) + (ticks[0] ?? 0);
  const stts = fullBox('stts', 0, 0, u32(runs.length), ...runs.flatMap(([count, delta]) => [u32(count), u32(delta)]));
  return { stts, total };
}

function sampleTables(samples: Sample[], offsets: number[], use64: boolean): Bytes {
  return concat([
    fullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)), // every chunk holds one sample
    fullBox('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.data.length))),
    use64
      ? fullBox('co64', 0, 0, u32(offsets.length), ...offsets.map(u64))
      : fullBox('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)),
  ]);
}

/** MPEG-4 descriptor: tag + length (4-byte form, always valid) + body. */
function descriptor(tag: number, ...body: Bytes[]): Bytes {
  const b = concat(body);
  const n = b.length;
  return concat([
    u8(tag),
    Uint8Array.of(0x80 | ((n >> 21) & 0x7f), 0x80 | ((n >> 14) & 0x7f), 0x80 | ((n >> 7) & 0x7f), n & 0x7f),
    b,
  ]);
}

function esds(audioSpecificConfig: Bytes): Bytes {
  const decoderConfig = descriptor(
    0x04,
    u8(0x40), // MPEG-4 audio
    u8(0x15), // audio stream
    zeros(3), // buffer size
    u32(0), u32(0), // max / avg bitrate (unknown)
    descriptor(0x05, audioSpecificConfig)
  );
  const es = descriptor(0x03, u16(0), u8(0), decoderConfig, descriptor(0x06, u8(0x02)));
  return fullBox('esds', 0, 0, es);
}

/** Opus-in-MP4 config box, built from an OpusHead (RFC 7845) or defaults. */
function dOps(opusHead: Bytes, channels: number, sampleRate: number): Bytes {
  let preSkip = 312;
  let gain = 0;
  if (opusHead.length >= 19 && new TextDecoder().decode(opusHead.subarray(0, 8)) === 'OpusHead') {
    const v = new DataView(opusHead.buffer, opusHead.byteOffset, opusHead.byteLength);
    preSkip = v.getUint16(10, true);
    gain = v.getInt16(16, true);
  }
  const g = new Uint8Array(2);
  new DataView(g.buffer).setInt16(0, gain);
  return box('dOps', u8(0), u8(channels), u16(preSkip), u32(sampleRate), g, u8(0));
}

/** AudioSpecificConfig for AAC-LC, for encoders that do not provide one. */
export function buildAacConfig(sampleRate: number, channels: number): Uint8Array {
  const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  const idx = Math.max(0, rates.indexOf(sampleRate));
  const objectType = 2; // AAC-LC
  return Uint8Array.of((objectType << 3) | (idx >> 1), ((idx & 1) << 7) | (channels << 3));
}
