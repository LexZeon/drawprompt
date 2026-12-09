// Plays an MP4 in a headless browser and reports what it really contains: size, duration, and
// PNG snapshots at the given times, so a person (or an agent) can look at them.
//   node tools/media/verify.mjs <file.mp4> <out-dir> [t1 t2 ...]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { launch } from './cdp.mjs';

const file = resolve(process.argv[2]), out = resolve(process.argv[3] || '.'), times = process.argv.slice(4).map(Number);
mkdirSync(out, { recursive: true });
const data = readFileSync(file);
const server = createServer((req, res) => { if (req.url === '/v.mp4') { res.writeHead(200, { 'content-type': 'video/mp4' }); res.end(data); } else { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<video id=v muted playsinline></video><canvas id=c></canvas>'); } });
await new Promise((r) => server.listen(4878, '127.0.0.1', r));
const page = await launch({ width: 800, height: 450, port: 9389, url: 'http://127.0.0.1:4878/' });
try {
  const info = await page.eval(`(async()=>{const v=document.getElementById('v');v.src=URL.createObjectURL(await (await fetch('/v.mp4')).blob());await new Promise((r,j)=>{v.onloadedmetadata=r;v.onerror=()=>j(new Error('cannot play: '+(v.error&&v.error.message)))});
    await v.play(); await new Promise(r=>setTimeout(r,1500)); v.pause(); return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,playedTo:v.currentTime,frames:v.getVideoPlaybackQuality().totalVideoFrames}})()`);
  console.log(basename(file), JSON.stringify(info), (data.length / 1048576).toFixed(2) + ' MB');
  for (const t of times) {
    const r = await page.eval(`(async()=>{const v=document.getElementById('v'),c=document.getElementById('c');v.currentTime=${t};await new Promise(r=>v.onseeked=r);await new Promise(r=>setTimeout(r,120));c.width=v.videoWidth;c.height=v.videoHeight;const x=c.getContext('2d');x.drawImage(v,0,0);
      const px=(a,b)=>Array.from(x.getImageData(a,b,1,1).data.slice(0,3)).join(',');return {corner:px(8,8),png:c.toDataURL('image/png').split(',')[1]}})()`);
    writeFileSync(join(out, basename(file, '.mp4') + '-' + String(t).replace('.', '_') + 's.png'), Buffer.from(r.png, 'base64'));
    console.log(`  t=${t}s corner pixel rgb(${r.corner})  (paper is 245,240,230)`);
  }
} finally { await page.close(); server.close(); }
