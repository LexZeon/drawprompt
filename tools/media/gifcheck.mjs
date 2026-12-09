// Opens a GIF with the browser's own decoder and saves chosen frames as PNG, to look at them.
//   node tools/media/gifcheck.mjs <file.gif> <out-dir> [frame numbers, negative = from the end]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { launch } from './cdp.mjs';
const file = resolve(process.argv[2]), out = resolve(process.argv[3] || '.'), want = process.argv.slice(4).map(Number);
mkdirSync(out, { recursive: true }); const data = readFileSync(file);
const server = createServer((req, res) => { if (req.url === '/a.gif') { res.writeHead(200, { 'content-type': 'image/gif' }); res.end(data); } else { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<canvas id=c></canvas>'); } });
await new Promise((r) => server.listen(4879, '127.0.0.1', r));
const page = await launch({ width: 800, height: 450, port: 9390, url: 'http://127.0.0.1:4879/' });
try {
  const n = await page.eval(`(async()=>{window.dec=new ImageDecoder({data:await (await fetch('/a.gif')).arrayBuffer(),type:'image/gif'});await dec.tracks.ready;await dec.completed;return dec.tracks.selectedTrack.frameCount})()`);
  const r0 = await page.eval(`(async()=>{let t=0;const n=dec.tracks.selectedTrack.frameCount;for(let i=0;i<n;i++){const r=await dec.decode({frameIndex:i});t+=r.image.duration;r.image.close()}const r=await dec.decode({frameIndex:0});const o={w:r.image.displayWidth,h:r.image.displayHeight,seconds:t/1e6};r.image.close();return o})()`);
  console.log(basename(file), `${n} frames, ${r0.w}x${r0.h}, ${r0.seconds.toFixed(1)} s per loop, ${(data.length / 1048576).toFixed(2)} MB`);
  for (const w of want) {
    const i = w < 0 ? n + w : w;
    const png = await page.eval(`(async()=>{const r=await dec.decode({frameIndex:${i}});const c=document.getElementById('c');c.width=r.image.displayWidth;c.height=r.image.displayHeight;c.getContext('2d').drawImage(r.image,0,0);r.image.close();return c.toDataURL('image/png').split(',')[1]})()`);
    writeFileSync(join(out, basename(file, '.gif') + '-f' + i + '.png'), Buffer.from(png, 'base64'));
  }
} finally { await page.close(); server.close(); }
