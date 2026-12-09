// Prints what the H.264 stream inside an MP4 says about itself (profile, level, size, colour range).
//   node tools/media/sps.mjs <file.mp4>
import { readFileSync } from 'node:fs';
const buf = readFileSync(process.argv[2]), at = buf.indexOf(Buffer.from('avcC', 'latin1'));
const len = buf.readUInt16BE(at + 10), raw = buf.subarray(at + 12, at + 12 + len), b = [];
for (let i = 1; i < raw.length; i++) { if (i >= 3 && raw[i] === 3 && raw[i - 1] === 0 && raw[i - 2] === 0) continue; b.push(raw[i]); }
let p = 0; const u = (n) => { let v = 0; while (n--) { v = (v << 1) | ((b[p >> 3] >> (7 - (p & 7))) & 1); p++; } return v; };
const ue = () => { let z = 0; while (!u(1)) z++; return (1 << z) - 1 + u(z); };
const o = { profile: u(8) }; u(8); o.level = u(8) / 10; ue();
if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(o.profile)) { const c = ue(); if (c === 3) u(1); o.chroma = c === 1 ? '4:2:0' : String(c); o.bitDepth = ue() + 8; ue(); u(1); if (u(1)) throw new Error('scaling matrix'); }
ue(); const poc = ue(); if (poc === 0) ue(); else if (poc === 1) throw new Error('poc type 1');
o.refFrames = ue(); u(1); const wm = ue() + 1, hm = ue() + 1, fmo = u(1); if (!fmo) u(1); u(1);
let cl = 0, cr = 0, ct = 0, cb = 0; if (u(1)) { cl = ue(); cr = ue(); ct = ue(); cb = ue(); }
o.width = wm * 16 - (cl + cr) * 2; o.height = hm * 16 * (2 - fmo) - (ct + cb) * 2;
if (u(1)) { if (u(1)) { if (u(8) === 255) u(32); } if (u(1)) u(1); if (u(1)) { u(3); o.fullRange = !!u(1); if (u(1)) { o.primaries = u(8); o.transfer = u(8); o.matrix = u(8); } } else o.signal = 'not stated'; } else o.vui = 'none';
const c = buf.indexOf(Buffer.from('colrnclx', 'latin1'));
if (c > 0) o.colrBox = { primaries: buf.readUInt16BE(c + 8), transfer: buf.readUInt16BE(c + 10), matrix: buf.readUInt16BE(c + 12), fullRange: !!(buf[c + 14] & 0x80) };
console.log(JSON.stringify(o));
