// Records the five "first steps" loops for the README's beginner section: draw a line, add a box and
// write in it, build a mind map, undo, copy the picture. The board is opened straight from disk
// (index.html, no script, no agent), the way a first-time user would by double-clicking the file.
//   node tools/media/basics.mjs <footage-dir> [docs/media] [en|zh]
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBoard } from './board.mjs';
import { startRecording } from './record.mjs';
import { clip, makeGif, smallPng } from './gif.mjs';
import { sleep } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.argv[2] || 'media-out'), OUT = resolve(process.argv[3] || 'docs/media'), LANG = process.argv[4] || 'en';
const T = { en: { box: 'Login', root: 'My app', a: 'Home', b: 'Settings' }, zh: { box: '登录', root: '我的应用', a: '首页', b: '设置' } }[LANG];
const sfx = LANG === 'en' ? '' : '.' + LANG, dir = join(SRC, LANG, 'basics');
mkdirSync(OUT, { recursive: true });

const b = await openBoard({ file: pathToFileURL(resolve(HERE, '../../skills/drawprompt/app/index.html')).href, width: 1280, height: 720, lang: LANG });
const p = b.page;
let man, rec;
try {
  await sleep(800);
  await p.rawMove(560, 420);
  rec = await startRecording(p, dir);
  writeFileSync(join(OUT, 'step-open' + sfx + '.png'), smallPng(await (async () => { const f = join(dir, 'open.png'); await p.shot(f); return f; })()));
  // 1. a line: the pen is already selected when the board opens
  await p.hold(500);
  const wave = []; for (let i = 0; i <= 40; i++) wave.push([230 + i * 5.5, 262 - 34 * Math.sin((i / 40) * Math.PI * 3)]);
  await p.drag(wave, { stepLen: 7 }); await p.hold(900);
  rec.mark('line');
  // 2. a box with a word in it
  await p.click('#dock [data-t=rect]'); await p.drag([[230, 370], [400, 455]]); await p.hold(300);
  await p.click(315, 412, { count: 2 }); await p.hold(200); await p.type(T.box, { per: 4 }); await p.hold(300);
  await p.click(560, 520); await p.hold(900);
  rec.mark('box');
  // 3. a mind map
  await p.click('#dock [data-t=node]'); await p.click(500, 290); await p.type(T.root, { per: 4 });
  await p.key('Tab'); await p.hold(200); await p.type(T.a, { per: 4 });
  await p.key('Enter'); await p.key('Enter'); await p.hold(200); await p.type(T.b, { per: 4 });
  await p.key('Escape'); await p.key('Escape'); await p.move(560, 520); await p.hold(900);
  rec.mark('map');
  // 4. undo, then redo
  await p.click('#bUndo'); await p.hold(900); await p.click('#bUndo'); await p.hold(900);
  await p.click('#bRedo'); await p.hold(600); await p.click('#bRedo'); await p.hold(900);
  rec.mark('undo');
  // 5. copy the picture
  await p.click('#send'); await sleep(500); await p.hold(500);   // short: the "copied" message goes away after about 3 seconds
  rec.mark('copy');
  console.log('toast:', await p.eval("document.getElementById('toastMsg').textContent"), '| on the board:', JSON.stringify((await b.els()).map((e) => e.text || e.type)));
  man = await rec.stop();
} finally { await b.close(); }

const A = { x: 0, y: 120, w: 800, h: 450 }, B = { x: 0, y: 270, w: 800, h: 450 }, C = { x: 420, y: 262, w: 860, h: 458 };
const gif = (name, from, to, crop) => { const f = join(OUT, name + sfx + '.gif'); writeFileSync(f, makeGif(clip(dir, man, from, to, { speed: 1.25, gifFps: 12, endHold: 2 }), { scale: 1, crop })); console.log(`${name + sfx}.gif  ${(statSync(f).size / 1024).toFixed(0)} KB`); };
gif('step-draw', 0, 'line', A);
gif('step-box', 'line', 'box', A);
gif('step-map', 'box', 'map', A);
gif('step-undo', 'map', 'undo', B);
gif('step-copy', 'undo', 'copy', C);
