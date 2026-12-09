// A small MP4 writer: one H.264 video track, no audio, index before the data ("fast start").
// samples: [{ data: Buffer (AVC length-prefixed), key: boolean }], avcC: Buffer (decoder configuration record)

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n & 0xffff); return b; };
const zeros = (n) => Buffer.alloc(n);
const str = (s) => Buffer.from(s, 'latin1');
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), str(type), body]); };
const full = (type, version, flags, ...parts) => box(type, Buffer.from([version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts);
const MATRIX = Buffer.concat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);

export function muxMp4({ samples, avcC, width, height, fps = 30, color }) {
  const n = samples.length, mediaScale = fps * 1000, delta = 1000, movieScale = 1000;
  const movieDur = Math.round((n * 1000) / fps), mediaDur = n * delta;
  const ftyp = box('ftyp', str('isom'), u32(0x200), str('isom'), str('iso2'), str('avc1'), str('mp41'));
  const colr = color ? box('colr', str('nclx'), u16(color.primaries), u16(color.transfer), u16(color.matrix), Buffer.from([color.fullRange ? 0x80 : 0])) : Buffer.alloc(0);
  const avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(width), u16(height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(0x18), u16(0xffff),
    box('avcC', avcC), colr, box('pasp', u32(1), u32(1)));
  const keys = []; samples.forEach((s, i) => { if (s.key) keys.push(i + 1); });
  const stbl = (dataOffset) => box('stbl',
    full('stsd', 0, 0, u32(1), avc1),
    full('stts', 0, 0, u32(1), u32(n), u32(delta)),
    full('stss', 0, 0, u32(keys.length), ...keys.map(u32)),
    full('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)),
    full('stsz', 0, 0, u32(0), u32(n), ...samples.map((s) => u32(s.data.length))),
    full('stco', 0, 0, u32(1), u32(dataOffset)));
  const moov = (dataOffset) => box('moov',
    full('mvhd', 0, 0, u32(0), u32(0), u32(movieScale), u32(movieDur), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(movieDur), zeros(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(width << 16), u32(height << 16)),
      box('mdia',
        full('mdhd', 0, 0, u32(0), u32(0), u32(mediaScale), u32(mediaDur), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), str('vide'), zeros(12), str('VideoHandler\0')),
        box('minf',
          full('vmhd', 0, 1, u16(0), zeros(6)),
          box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          stbl(dataOffset)))));
  const moovLen = moov(0).length;
  const total = samples.reduce((a, s) => a + s.data.length, 0);
  return Buffer.concat([ftyp, moov(ftyp.length + moovLen + 8), u32(total + 8), str('mdat'), ...samples.map((s) => s.data)]);
}
