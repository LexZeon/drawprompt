// A small animated-GIF writer for screen recordings: reads the recorder's PNG frames, halves them,
// picks one 255-colour palette, and stores only what changed between frames. No dependencies.
import { readFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

export function decodePng(buf) {
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || (ct !== 2 && ct !== 6) || d[12]) throw new Error('unsupported PNG'); }
    else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
    o += len + 12;
  }
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, d = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[d + x - bpp] : 0, b = y ? px[d + x - stride] : 0, c = x >= bpp && y ? px[d + x - stride - bpp] : 0; let v = raw[s + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[d + x] = v;
    }
  }
  return { w, h, bpp, px };
}

// box-filter downscale by an integer factor, optional crop (in source pixels) -> RGB
function shrink(img, k, crop) {
  const cx = crop ? crop.x : 0, cy = crop ? crop.y : 0, cw = crop ? crop.w : img.w, ch = crop ? crop.h : img.h;
  const w = Math.floor(cw / k), h = Math.floor(ch / k), out = Buffer.alloc(w * h * 3), { px, bpp } = img, stride = img.w * bpp, n = k * k;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j++) { let s = (cy + y * k + j) * stride + (cx + x * k) * bpp; for (let i = 0; i < k; i++, s += bpp) { r += px[s]; g += px[s + 1]; b += px[s + 2]; } }
    const d = (y * w + x) * 3; out[d] = r / n; out[d + 1] = g / n; out[d + 2] = b / n;
  }
  return { w, h, rgb: out };
}

function medianCut(hist, max) {
  const cols = []; for (let i = 0; i < 32768; i++) if (hist[i]) cols.push(i);
  const ch = (c, k) => (c >> (10 - 5 * k)) & 31;
  let boxes = [cols];
  const range = (bx) => { let best = 0, bk = 0; for (let k = 0; k < 3; k++) { let lo = 31, hi = 0; for (const c of bx) { const v = ch(c, k); if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > best) { best = hi - lo; bk = k; } } return [best, bk]; };
  // Split the box that spans the widest colour range, in the middle of that range. (Splitting by pixel count
  // would spend the palette on the paper texture and leave too few entries for text and thin coloured lines.)
  while (boxes.length < max) {
    let pick = -1, score = 0, pk = 0;
    boxes.forEach((bx, i) => { if (bx.length < 2) return; const [rg, k] = range(bx); let wt = 0; for (const c of bx) wt += hist[c]; const s = rg + Math.log2(1 + wt) / 64; if (s > score) { score = s; pick = i; pk = k; } });
    if (pick < 0) break;
    const bx = boxes[pick]; let lo = 31, hi = 0; for (const c of bx) { const v = ch(c, pk); if (v < lo) lo = v; if (v > hi) hi = v; }
    const mid = (lo + hi) / 2, A = bx.filter((c) => ch(c, pk) <= mid), B = bx.filter((c) => ch(c, pk) > mid);
    boxes.splice(pick, 1, A, B);
  }
  return boxes.map((bx) => { let r = 0, g = 0, b = 0, t = 0; for (const c of bx) { const n = hist[c]; r += ch(c, 0) * n; g += ch(c, 1) * n; b += ch(c, 2) * n; t += n; } return [Math.round((r / t) * 8.226), Math.round((g / t) * 8.226), Math.round((b / t) * 8.226)]; });
}

function lzw(idx, minBits) {
  const out = []; let cur = 0, bits = 0; const blocks = [];
  const emit = (code, size) => { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
  const clear = 1 << minBits, eoi = clear + 1; let size = minBits + 1, next = eoi + 1; let dict = new Map();
  emit(clear, size); let pre = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const c = idx[i], key = (pre << 8) | c, hit = dict.get(key);
    if (hit !== undefined) { pre = hit; continue; }
    emit(pre, size);
    if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
    else { emit(clear, size); dict = new Map(); size = minBits + 1; next = eoi + 1; }
    pre = c;
  }
  emit(pre, size); emit(eoi, size); if (bits) out.push(cur & 255);
  for (let i = 0; i < out.length; i += 255) { const part = out.slice(i, i + 255); blocks.push(Buffer.from([part.length, ...part])); }
  blocks.push(Buffer.from([0])); return Buffer.concat(blocks);
}

function quantize(imgs) {
  const hist = new Uint32Array(32768);
  for (const im of imgs) for (let i = 0; i < im.rgb.length; i += 3) hist[((im.rgb[i] >> 3) << 10) | ((im.rgb[i + 1] >> 3) << 5) | (im.rgb[i + 2] >> 3)]++;
  const pal = medianCut(hist, 255), map = new Int16Array(32768).fill(-1);
  const near = (c) => { if (map[c] >= 0) return map[c]; const r = ((c >> 10) & 31) * 8.226, g = ((c >> 5) & 31) * 8.226, b = (c & 31) * 8.226; let best = 0, bd = 1e9; for (let i = 0; i < pal.length; i++) { const d = (pal[i][0] - r) ** 2 + (pal[i][1] - g) ** 2 + (pal[i][2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return (map[c] = best); };
  const index = (im) => { const cur = new Uint8Array(im.w * im.h); for (let i = 0, j = 0; j < cur.length; i += 3, j++) cur[j] = near(((im.rgb[i] >> 3) << 10) | ((im.rgb[i + 1] >> 3) << 5) | (im.rgb[i + 2] >> 3)); return cur; };
  return { pal, index };
}

// A screenshot as a 255-colour PNG: a fraction of the size, and flat interface colours lose nothing visible.
export function smallPng(file, { scale = 1 } = {}) {
  const im = shrink(decodePng(readFileSync(file)), scale), { pal, index } = quantize([im]), idx = index(im), { w, h } = im;
  const raw = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) Buffer.from(idx.buffer, y * w, w).copy(raw, y * (w + 1) + 1);
  const chunk = (type, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(type, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)) >>> 0, d.length + 8); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', Buffer.from(pal.flat())), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// frames: [{ file, cs }] (cs = hundredths of a second). Returns a Buffer.
export function makeGif(frames, { scale = 2, crop } = {}) {
  const merged = []; for (const f of frames) { const l = merged[merged.length - 1]; if (l && l.file === f.file) l.cs += f.cs; else merged.push({ ...f }); }
  const imgs = merged.map((f) => shrink(decodePng(readFileSync(f.file)), scale, crop));
  const { w, h } = imgs[0], { pal, index } = quantize(imgs);
  const parts = [Buffer.from('GIF89a', 'latin1')];
  const lsd = Buffer.alloc(7); lsd.writeUInt16LE(w, 0); lsd.writeUInt16LE(h, 2); lsd[4] = 0xf7; parts.push(lsd);
  const gct = Buffer.alloc(768); pal.forEach((p, i) => { gct[i * 3] = p[0]; gct[i * 3 + 1] = p[1]; gct[i * 3 + 2] = p[2]; }); parts.push(gct);
  parts.push(Buffer.from([0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0', 'latin1'), 3, 1, 0, 0, 0]));
  let prev = null; const out = [];   // out: [{ cs, x, y, w, h, idx }]
  for (let n = 0; n < imgs.length; n++) {
    const cur = index(imgs[n]);
    if (!prev) { out.push({ cs: merged[n].cs, x: 0, y: 0, w, h, idx: cur }); prev = cur; continue; }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cur[y * w + x] !== prev[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { out[out.length - 1].cs += merged[n].cs; continue; }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, idx = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const p = (y0 + y) * w + x0 + x; idx[y * bw + x] = cur[p] === prev[p] ? 255 : cur[p]; }
    out.push({ cs: merged[n].cs, x: x0, y: y0, w: bw, h: bh, idx, tr: true }); prev = cur;
  }
  for (const f of out) {
    const gce = Buffer.from([0x21, 0xf9, 4, (1 << 2) | (f.tr ? 1 : 0), 0, 0, 255, 0]); gce.writeUInt16LE(Math.min(65535, Math.max(2, Math.round(f.cs))), 4);
    const id = Buffer.alloc(10); id[0] = 0x2c; id.writeUInt16LE(f.x, 1); id.writeUInt16LE(f.y, 3); id.writeUInt16LE(f.w, 5); id.writeUInt16LE(f.h, 7);
    parts.push(gce, id, Buffer.from([8]), lzw(f.idx, 8));
  }
  parts.push(Buffer.from([0x3b])); return Buffer.concat(parts);
}

// pick frames from a recording: manifest + range (frame numbers or mark names) -> [{file, cs}]
export function clip(dir, man, from, to, { speed = 1, gifFps = 10, endHold = 1.5 } = {}) {
  const a = typeof from === 'string' ? man.marks[from] : from, b = typeof to === 'string' ? man.marks[to] : (to ?? man.frames.length);
  const step = (man.fps / gifFps) * speed, cs = 100 / gifFps, out = [];
  for (let t = a; t < b; t += step) out.push({ file: dir + '/' + man.frames[Math.floor(t)], cs });
  out.push({ file: dir + '/' + man.frames[b - 1], cs: endHold * 100 }); return out;
}
