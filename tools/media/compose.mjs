// Compositor: lays recorded board frames, captions and text cards onto a canvas in a headless browser,
// encodes with the browser's own H.264 encoder (WebCodecs) and writes an MP4. No ffmpeg needed.
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { launch } from './cdp.mjs';
import { muxMp4 } from './mp4.mjs';

const PAGE = String.raw`<!doctype html><meta charset="utf-8"><body style="margin:0;background:#f5f0e6"><canvas id="c"></canvas><script>
const PAPER = '#f5f0e6', INK = '#2b2a28', INK2 = '#6d675d', SEAL = '#c8442f';
const HAND = '"LXGW WenKai","Xiaolai SC","Kaiti SC","STKaiti","KaiTi","楷体",Georgia,serif';
const UI = '"Inter","Segoe UI","Microsoft YaHei UI",sans-serif', MONO = 'Consolas,"Cascadia Mono",monospace';
let cv = document.getElementById('c'), ctx, W, H, K, enc, chunks = [], config = null, encErr = null, n = 0, lastTs = -1;
const cache = new Map();
async function bmp(url) {
  if (cache.has(url)) return cache.get(url);
  const b = await createImageBitmap(await (await fetch(url)).blob());
  cache.set(url, b); if (cache.size > 6) { const k = cache.keys().next().value; cache.get(k).close(); cache.delete(k); }
  return b;
}
function setup(w, h) { W = w; H = h; K = w / 1920; cv.width = w; cv.height = h; ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true }); }
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(s, x, y, font, color, align = 'center') { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); }
function wrap(s, font, maxW) { ctx.font = font; const out = []; let line = ''; for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
function seal(cx, cy, s) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-4 * Math.PI / 180);
  ctx.fillStyle = 'rgba(200,68,47,.18)'; rr(-s / 2 - s * .07, -s / 2 - s * .07, s * 1.14, s * 1.14, s * .26); ctx.fill();
  ctx.fillStyle = SEAL; rr(-s / 2, -s / 2, s, s, s * .2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,220,.35)'; ctx.lineWidth = s * .05; rr(-s / 2 + s * .05, -s / 2 + s * .05, s * .9, s * .9, s * .16); ctx.stroke();
  text('画', 0, s * .03, '600 ' + s * .62 + 'px ' + HAND, '#fbf3e6'); ctx.restore();
}
function paper() { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, 1920, 1080); ctx.fillStyle = 'rgba(43,42,40,.05)'; for (let y = 30; y < 1080; y += 40) for (let x = 30; x < 1920; x += 40) ctx.fillRect(x, y, 2, 2); }
function ease(t) { t = Math.max(0, Math.min(1, t)); return 1 - Math.pow(1 - t, 3); }
const CARDS = {
  problem(p) { const a = ease(p * 4); ctx.globalAlpha = a; text('Some things are easier', 960, 480 + (1 - a) * 14, '72px ' + HAND, INK); text('to draw than to say.', 960, 580 + (1 - a) * 14, '72px ' + HAND, INK); ctx.globalAlpha = 1; },
  title(p) {
    const a = ease(p * 4); ctx.globalAlpha = a; seal(960, 370, 120);
    text('DrawPrompt', 960, 520, '600 104px ' + HAND, INK); text('Sketch it. Your coding agent reads it.', 960, 630, '44px ' + HAND, INK2);
    text('SKETCH  →  AGENT', 960, 710, '500 22px ' + UI, SEAL); ctx.globalAlpha = 1;
  },
  install(p) {
    const a = ease(p * 4); ctx.globalAlpha = a;
    text('Install: send your agent one sentence', 960, 300, '60px ' + HAND, INK);
    ctx.fillStyle = 'rgba(255,255,255,.72)'; rr(260, 400, 1400, 210, 22); ctx.fill(); ctx.strokeStyle = 'rgba(43,42,40,.14)'; ctx.lineWidth = 2; rr(260, 400, 1400, 210, 22); ctx.stroke();
    ctx.fillStyle = SEAL; rr(260, 400, 8, 210, 4); ctx.fill();
    text('Please install DrawPrompt from', 960, 455, '34px ' + MONO, INK); text('https://github.com/LexZeon/drawprompt', 960, 505, '600 34px ' + MONO, INK); text("by following the repository's AGENTS.md.", 960, 555, '34px ' + MONO, INK);
    text('Works with Claude Code, Codex, Cursor, OpenCode, Gemini CLI and others.', 960, 700, '34px ' + HAND, INK2);
    text('Needs Node.js 18+. No dependencies. Runs on your own computer.', 960, 760, '34px ' + HAND, INK2); ctx.globalAlpha = 1;
  },
  end(p) {
    const a = ease(p * 4); ctx.globalAlpha = a; seal(960, 330, 96);
    text('github.com/LexZeon/drawprompt', 960, 480, '600 76px ' + HAND, INK);
    text('Open source, MIT. A first release, tested on one Windows PC so far.', 960, 590, '36px ' + HAND, INK2);
    text('Touch, stylus and voice input are not tested yet. Feedback is welcome.', 960, 645, '36px ' + HAND, INK2); ctx.globalAlpha = 1;
  },
};
async function draw(f) {
  ctx.setTransform(K, 0, 0, K, 0, 0); paper();
  if (f.img) {
    const b = await bmp(f.img), x = 96, y = 18, w = 1728, h = 972;
    ctx.save(); ctx.shadowColor = 'rgba(70,50,20,.28)'; ctx.shadowBlur = 44; ctx.shadowOffsetY = 16; ctx.fillStyle = PAPER; rr(x, y, w, h, 20); ctx.fill(); ctx.restore();
    ctx.save(); rr(x, y, w, h, 20); ctx.clip(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(b, x, y, w, h); ctx.restore();
    ctx.strokeStyle = 'rgba(43,42,40,.16)'; ctx.lineWidth = 1.5; rr(x, y, w, h, 20); ctx.stroke();
    if (f.cap) { ctx.globalAlpha = f.capA == null ? 1 : f.capA; text(f.cap, 960, 1037, '38px ' + HAND, INK); ctx.globalAlpha = 1; }
  }
  if (f.card) CARDS[f.card](f.p || 0);
  if (f.thumb) {
    const b = await bmp(f.thumb), w = 1420, h = w * b.height / b.width, x = 720, y = 170;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(1.6 * Math.PI / 180); ctx.shadowColor = 'rgba(70,50,20,.32)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.fillStyle = PAPER; rr(-w / 2, -h / 2, w, h, 18); ctx.fill(); ctx.shadowColor = 'transparent';
    rr(-w / 2, -h / 2, w, h, 18); ctx.clip(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(b, -w / 2, -h / 2, w, h); ctx.restore();
    seal(150, 180, 110); text('DrawPrompt', 230, 185, '600 92px ' + HAND, INK, 'left');
    let y0 = 430; for (const l of ['Draw it.', 'Your agent', 'reads it.']) { text(l, 90, y0, '600 118px ' + HAND, INK, 'left'); y0 += 138; }
    text('A sketch board for coding agents', 92, 880, '40px ' + HAND, SEAL, 'left'); text('open source · runs locally', 92, 940, '34px ' + HAND, INK2, 'left');
  }
  if (f.fade) { ctx.globalAlpha = f.fade; ctx.fillStyle = PAPER; ctx.fillRect(0, 0, 1920, 1080); ctx.globalAlpha = 1; }
}
async function startVideo(w, h, fps, bitrate, qp) {
  setup(w, h); chunks = []; n = 0; config = null; encErr = null; lastTs = -1; window.fps = fps;
  enc = new VideoEncoder({ output(c, meta) { const d = new Uint8Array(c.byteLength); c.copyTo(d); if (chunks.length && c.timestamp <= lastTs) encErr = 'frames came out of order'; lastTs = c.timestamp; chunks.push({ d, key: c.type === 'key' }); if (meta && meta.decoderConfig && meta.decoderConfig.description && !config) { const dc = meta.decoderConfig; config = { desc: new Uint8Array(dc.description.buffer || dc.description), color: dc.colorSpace ? (dc.colorSpace.toJSON ? dc.colorSpace.toJSON() : dc.colorSpace) : null }; } }, error(e) { encErr = String(e); } });
  window.qp = qp || 0;
  // Fixed quality (quantizer) when asked for: screen recordings are mostly still, and a bitrate target lets the
  // encoder go soft right after a big change. Otherwise a bitrate target.
  const cfg = { codec: 'avc1.640028', width: w, height: h, framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality', ...(qp ? { bitrateMode: 'quantizer' } : { bitrate, bitrateMode: 'variable' }) };
  const s = await VideoEncoder.isConfigSupported(cfg); if (!s.supported) throw new Error('H.264 encoding is not available in this browser');
  enc.configure(cfg); return true;
}
// RGB canvas -> I420 in BT.709 limited range, the form every player and upload pipeline expects for HD video.
// (Handing the canvas straight to the encoder gives full-range video, which some players show too contrasty.)
function toI420() {
  const d = ctx.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H * 3 / 2), cw = W >> 1; let u = W * H, v = u + (W * H >> 2);
  for (let y = 0; y < H; y++) { let i = y * W * 4, o = y * W; for (let x = 0; x < W; x++, i += 4) out[o++] = (4096 + 46.742 * d[i] + 157.243 * d[i + 1] + 15.874 * d[i + 2] + 128) >> 8; }
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, j = i + W * 4, r = (d[i] + d[i + 4] + d[j] + d[j + 4]) / 4, g = (d[i + 1] + d[i + 5] + d[j + 1] + d[j + 5]) / 4, b = (d[i + 2] + d[i + 6] + d[j + 2] + d[j + 6]) / 4;
    out[u++] = (32768 - 25.765 * r - 86.674 * g + 112.439 * b + 128) >> 8; out[v++] = (32768 + 112.439 * r - 102.129 * g - 10.310 * b + 128) >> 8;
  }
  return out;
}
async function addFrames(list) {
  for (const f of list) {
    await draw(f); const yuv = toI420();
    for (let r = 0; r < (f.repeat || 1); r++) {
      const vf = new VideoFrame(yuv, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: Math.round(n * 1e6 / window.fps), duration: Math.round(1e6 / window.fps), colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } });
      enc.encode(vf, window.qp ? { keyFrame: n % 60 === 0, avc: { quantizer: window.qp } } : { keyFrame: n % 60 === 0 }); vf.close(); n++;
      while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 4));
    }
  }
  if (encErr) throw new Error(encErr); return n;
}
async function finish() { await enc.flush(); enc.close(); if (encErr) throw new Error(encErr); return { count: chunks.length, sizes: chunks.map(c => c.d.length), keys: chunks.map(c => c.key ? 1 : 0), desc: Array.from(config.desc), color: config.color }; }
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function take(from, to) { let len = 0; for (let i = from; i < to; i++) len += chunks[i].d.length; const u = new Uint8Array(len); let o = 0; for (let i = from; i < to; i++) { u.set(chunks[i].d, o); o += chunks[i].d.length; } return b64(u); }
async function still(f, w, h) { setup(w, h); await draw(f); return cv.toDataURL('image/png').split(',')[1]; }
</script>`;

export async function openCompositor(framesRoot, { port = 4877, cdpPort = 9388 } = {}) {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/' || url === '/compose.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
    const file = normalize(join(framesRoot, url));
    if (!file.startsWith(normalize(framesRoot)) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }); createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const page = await launch({ width: 960, height: 540, port: cdpPort, url: `http://127.0.0.1:${port}/` });
  const call = (fn, ...args) => page.eval(`${fn}(${args.map((a) => JSON.stringify(a)).join(',')})`);
  return {
    // frames: [{ img, cap, capA, card, p, fade, repeat }]
    async video(frames, { width = 1920, height = 1080, fps = 30, bitrate = 5e6, qp = 0 } = {}) {
      await call('startVideo', width, height, fps, bitrate, qp);
      for (let i = 0; i < frames.length; i += 40) await call('addFrames', frames.slice(i, i + 40));
      const info = await call('finish'); const samples = []; let i = 0;
      while (i < info.count) {
        let j = i, bytes = 0; while (j < info.count && (j === i || bytes + info.sizes[j] < 3e6)) bytes += info.sizes[j++];
        const buf = Buffer.from(await call('take', i, j), 'base64'); let o = 0;
        for (let k = i; k < j; k++) { samples.push({ data: buf.subarray(o, o + info.sizes[k]), key: !!info.keys[k] }); o += info.sizes[k]; }
        i = j;
      }
      const P = { bt709: 1, smpte170m: 6, bt470bg: 5 }, TR = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, M = { bt709: 1, smpte170m: 6, bt470bg: 5, rgb: 0 };
      const c = info.color, color = c && c.primaries ? { primaries: P[c.primaries] || 1, transfer: TR[c.transfer] || 1, matrix: M[c.matrix] ?? 1, fullRange: !!c.fullRange } : null;
      return { mp4: muxMp4({ samples, avcC: Buffer.from(info.desc), width, height, fps, color }), frames: samples.length, color: c };
    },
    async png(frame, width = 1920, height = 1080) { return Buffer.from(await call('still', frame, width, height), 'base64'); },
    page,
    async close() { await page.close(); server.close(); },
  };
}
