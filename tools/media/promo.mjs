// Builds the promo video from the footage recorded by scenes.mjs.
//   node tools/media/promo.mjs <footage-dir> <out-dir>
// Writes drawprompt-promo-1080p.mp4, drawprompt-promo-720p.mp4, thumbnail.png, captions.en.srt, captions.zh.srt
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openCompositor } from './compose.mjs';

const SRC = resolve(process.argv[2] || 'media-out'), OUT = resolve(process.argv[3] || 'docs/media/promo');
const FPS = 30, FADE = 8;
mkdirSync(OUT, { recursive: true });
const man = (s) => JSON.parse(readFileSync(join(SRC, 'en', s, 'manifest.json'), 'utf8'));

const ZH = {
  'Some things are easier to draw than to say.': '有些东西，画出来比说出来容易。',
  'DrawPrompt. Sketch it. Your coding agent reads it.': 'DrawPrompt：你画，你的编程 agent 来读。',
  'Your agent opens a sketch board in your browser.': 'agent 在你的浏览器里打开一块画板。',
  'Build a mind map with Tab and Enter.': '用 Tab 和 Enter 搭思维导图。',
  'Boxes and arrows that mean something.': '方框和带含义的箭头。',
  'Or just draw on it.': '也可以直接手绘。',
  'Typing works too.': '打字也行。',
  'The agent gets the picture, and this text.': 'agent 拿到图片，还有这段文字。',
  'One click hands it over.': '点一下就交给它。',
  'Not sure where to start? Use a template.': '不知道从哪画起？用模板。',
  'It also works the other way: the agent draws how it sees your project.': '反过来也行：agent 把它理解的项目画给你看。',
  'It can walk you through it.': '它可以带你看一遍。',
  'You answer by stamping. No long reply to write.': '你盖章来回答，不用写长回复。',
  'Or stick a note on it.': '或者贴一张便签。',
  'Tick the option you want.': '在想要的方案上打勾。',
  'The agent reads exactly what you changed.': 'agent 读到的正是你改了什么。',
  "Install: send your agent one sentence. Please install DrawPrompt from https://github.com/LexZeon/drawprompt by following the repository's AGENTS.md.": '安装：把这句话发给你的 agent。Please install DrawPrompt from https://github.com/LexZeon/drawprompt by following the repository\'s AGENTS.md.',
  'github.com/LexZeon/drawprompt. Open source, MIT. A first release, tested on one Windows PC so far.': 'github.com/LexZeon/drawprompt。开源，MIT 许可。这是第一个版本，目前只在一台 Windows 电脑上测过。',
};

const frames = [];   // what the compositor draws, one entry per run of identical frames
const subs = [];     // [startFrame, endFrame, text]
let N = 0;
const push = (f) => { const l = frames[frames.length - 1]; const key = JSON.stringify(f); if (l && l.key === key) l.repeat++; else frames.push({ ...f, key, repeat: 1 }); N++; };
const sub = (from, text) => { const l = subs[subs.length - 1]; if (l && l[1] == null) l[1] = from; if (text) subs.push([from, null, text]); };

function card(id, seconds, text) {
  const n = Math.round(seconds * FPS); sub(N, text);
  for (let i = 0; i < n; i++) push({ card: id, p: Math.min(1, Math.round((i / 24) * 12) / 12), fade: i < FADE ? 1 - i / FADE : i >= n - FADE ? (i - (n - FADE) + 1) / FADE : 0 });
}
// part of a recorded scene. from/to: mark names or frame numbers; speed > 1 plays faster
function clip(scene, from, to, speed = 1, { fadeIn = false, fadeOut = false } = {}) {
  const m = man(scene), a = typeof from === 'string' ? m.marks[from] : from, b = to == null ? m.frames.length : typeof to === 'string' ? m.marks[to] : to;
  const capAt = (t) => { let c = ['', 0]; for (const [f, s] of m.captions) if (f <= t) c = [s, f]; return c; };
  const n = Math.round((b - a) / speed); let lastCap = null, capStart = 0;
  for (let i = 0; i < n; i++) {
    const t = Math.min(b - 1, Math.floor(a + i * speed)), [cap] = capAt(t);
    if (cap !== lastCap) { lastCap = cap; capStart = i; sub(N, cap); }
    const age = i - capStart;
    push({ img: `/en/${scene}/${m.frames[t]}`, cap, capA: age < 6 ? (age + 1) / 6 : 1, fade: fadeIn && i < FADE ? 1 - i / FADE : fadeOut && i >= n - FADE ? (i - (n - FADE) + 1) / FADE : 0 });
  }
}

card('problem', 2.4, 'Some things are easier to draw than to say.');
card('title', 2.2, 'DrawPrompt. Sketch it. Your coding agent reads it.');
clip('draw', 0, 45, 0.6, { fadeIn: true });
clip('draw', 45, 'mapDone', 2.1);
clip('draw', 'mapDone', 'drawn', 2.1);
clip('draw', 'drawn', null, 1.35, { fadeOut: true });
clip('template', 0, null, 2, { fadeIn: true, fadeOut: true });
clip('reply', 0, 78, 0.75, { fadeIn: true });
clip('reply', 78, 'toured', 1.8);
clip('reply', 'toured', 'picked', 1.9);
clip('reply', 'picked', null, 1.3, { fadeOut: true });
card('install', 4.5, "Install: send your agent one sentence. Please install DrawPrompt from https://github.com/LexZeon/drawprompt by following the repository's AGENTS.md.");
card('end', 4, 'github.com/LexZeon/drawprompt. Open source, MIT. A first release, tested on one Windows PC so far.');
sub(N, '');
console.log(`timeline: ${N} frames = ${(N / FPS).toFixed(1)} s, ${frames.length} drawn`);

const ts = (f) => { const ms = Math.round((f / FPS) * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const srt = (tr) => subs.map(([a, b, t], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${tr(t)}\n`).join('\n');
writeFileSync(join(OUT, 'captions.en.srt'), srt((t) => t));
writeFileSync(join(OUT, 'captions.zh.srt'), srt((t) => { if (!ZH[t]) throw new Error('no Chinese caption for: ' + t); return ZH[t]; }));

if (process.argv[4] !== 'srt') {
  const comp = await openCompositor(SRC);
  try {
    const list = frames.map(({ key, ...f }) => f);
    writeFileSync(join(OUT, 'thumbnail.png'), await comp.png({ thumb: '/en/stills/replied.png' }, 1280, 720));
    for (const [name, w, h, qp] of [['drawprompt-promo-1080p.mp4', 1920, 1080, 18], ['drawprompt-promo-720p.mp4', 1280, 720, 20]]) {
      const t0 = Date.now(), r = await comp.video(list, { width: w, height: h, fps: FPS, qp });
      writeFileSync(join(OUT, name), r.mp4);
      console.log(`${name}: ${(r.mp4.length / 1048576).toFixed(1)} MB, ${r.frames} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s to encode, colour ${JSON.stringify(r.color)}`);
    }
  } finally { await comp.close(); }
}
