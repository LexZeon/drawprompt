// Records the README pictures and the promo-video footage by using the real board with real mouse
// and keyboard events in a headless browser.
//   node tools/media/scenes.mjs <out-dir> [en|zh] [draw,reply,template]
// Each scene writes frames + manifest.json into <out-dir>/<lang>/<scene>/ and stills into <out-dir>/<lang>/stills/.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openBoard } from './board.mjs';
import { startRecording } from './record.mjs';
import { sleep } from './cdp.mjs';

const OUT = resolve(process.argv[2] || 'media-out');
const LANG = process.argv[3] || 'en';
const ONLY = (process.argv[4] || 'draw,reply,template').split(',');
const W = 1600, H = 900, SCALE = 1.08;           // 1728 x 972 pixels per frame
// the hand-over screen shows where the result was saved, so the demo project lives in a neutral folder
const PROJ = process.platform === 'win32' ? 'C:/Users/Public/drawprompt-demo' : '/tmp/drawprompt-demo';

const TEXT = {
  en: {
    askDraw: 'Sketch what the recipe app should do.',
    root: 'Recipe app', must: 'Must have', photo: 'Add by photo', search: 'Search by ingredient', cook: 'Cook mode',
    phone: 'Phone', api: 'API', rel: 'calls', note: 'Cook mode matters most.',
    askReply: 'This is how I see the project. Fix what is wrong, then pick A or B.',
    seed: {
      mindmap: 'Recipe app\n  [done] Recipes\n    [done] Add by photo @src/import/photo.ts\n    [doing] Search by ingredient @src/search/index.ts\n    [todo] Fuzzy match\n  [doing] Cook mode\n    [done] Step timer\n    [todo] Voice next-step\n  [todo] Sharing\n    [todo] Share a recipe',
      layout: 'right',
      options: [{ title: 'A: Search first', points: ['Finish fuzzy match', 'Cook mode waits a week'] }, { title: 'B: Cook mode first', points: ['Voice next-step now', 'Search stays basic'] }],
      tour: [['Recipes', 'Import and search live here. Photo import is done.'], ['Cook mode', 'The timer works. Voice control is not started.'], ['Sharing', 'Nothing built yet. Tell me if it belongs in v1.']],
    },
    fuzzy: 'Fuzzy match', share: 'Share a recipe', optB: 'B: Cook mode first', cookNote: 'Do this first',
    askTpl: 'Tell me about the project you have in mind.',
    cap: {
      open: 'Your agent opens a sketch board in your browser.', map: 'Build a mind map with Tab and Enter.', boxes: 'Boxes and arrows that mean something.',
      pen: 'Or just draw on it.', words: 'Typing works too.', reads: 'The agent gets the picture, and this text.', hand: 'One click hands it over.',
      agent: 'It also works the other way: the agent draws how it sees your project.', tour: 'It can walk you through it.',
      stamp: 'You answer by stamping. No long reply to write.', noteCap: 'Or stick a note on it.', pick: 'Tick the option you want.',
      changed: 'The agent reads exactly what you changed.', tpl: 'Not sure where to start? Use a template.',
    },
  },
  zh: {
    askDraw: '画一下这个菜谱应用要做什么。',
    root: '菜谱应用', must: '必须有', photo: '拍照添加', search: '按食材搜索', cook: '烹饪模式',
    phone: '手机', api: 'API', rel: '调用', note: '烹饪模式最重要。',
    askReply: '我理解的项目是这样。哪里不对直接改，然后选 A 或 B。',
    seed: {
      mindmap: '菜谱应用\n  [done] 菜谱\n    [done] 拍照添加 @src/import/photo.ts\n    [doing] 按食材搜索 @src/search/index.ts\n    [todo] 模糊匹配\n  [doing] 烹饪模式\n    [done] 步骤计时\n    [todo] 语音下一步\n  [todo] 分享\n    [todo] 分享菜谱',
      layout: 'right',
      options: [{ title: 'A：先做搜索', points: ['把模糊匹配做完', '烹饪模式晚一周'] }, { title: 'B：先做烹饪模式', points: ['现在就做语音下一步', '搜索先保持简单'] }],
      tour: [['菜谱', '导入和搜索都在这里。拍照导入已经做完。'], ['烹饪模式', '计时器能用了。语音控制还没开始。'], ['分享', '还没动工。告诉我它要不要进第一版。']],
    },
    fuzzy: '模糊匹配', share: '分享菜谱', optB: 'B：先做烹饪模式', cookNote: '先做这个',
    askTpl: '说说你想做的项目。',
    cap: {},
  },
};
const T = TEXT[LANG]; const C = new Proxy(T.cap, { get: (o, k) => o[k] || '' });
const stills = join(OUT, LANG, 'stills'); mkdirSync(stills, { recursive: true });

async function scene(name, opts, fn) {
  if (!ONLY.includes(name)) return;
  const b = await openBoard({ width: W, height: H, scale: SCALE, lang: LANG, projRoot: PROJ, ...opts });
  try {
    await sleep(1400);
    const rec = await startRecording(b.page, join(OUT, LANG, name));
    await fn(b, b.page, rec);
    const man = await rec.stop();
    console.log(`${LANG}/${name}: ${man.frames.length} frames (${(man.frames.length / 30).toFixed(1)} s), ${new Set(man.frames).size} unique`);
    if (b.stdout) console.log(b.stdout.split('\n').filter((l) => !/^(image|brief|scene):/.test(l)).slice(0, 40).join('\n'));
  } finally { await b.close(); }
}
const still = (rec, n) => rec.still(join(stills, n + '.png'));
const wobble = (cx, cy, rx, ry, n = 46) => { const pts = []; for (let i = 0; i <= n; i++) { const t = -2.5 + (i / n) * (Math.PI * 2 + 0.45); pts.push([cx + (rx + i * 0.16 + 3 * Math.sin(i * 0.9)) * Math.cos(t), cy + (ry + i * 0.1 + 2 * Math.cos(i * 0.7)) * Math.sin(t)]); } return pts; };

// ---- 1. you draw, the agent reads -------------------------------------------------------------
await scene('draw', { args: ['--ask', T.askDraw] }, async (b, p, rec) => {
  rec.say(C.open); await p.hold(1500);
  rec.say(C.map);
  await p.click('#dock [data-t=node]');
  await p.click(330, 330); await p.type(T.root);
  await p.key('Tab'); await p.type(T.must);
  await p.key('Tab'); await p.type(T.photo);
  await p.key('Enter'); await p.key('Enter'); await p.type(T.search);
  await p.key('Enter'); await p.key('Enter'); await p.type(T.cook);
  await p.key('Escape'); await p.key('Escape'); await p.hold(500);
  rec.mark('mapDone');
  rec.say(C.boxes);
  await p.click('#dock [data-t=rect]'); await p.drag([[430, 600], [590, 690]]); await p.key('Enter'); await p.type(T.phone); await p.key('Escape');
  await p.key('r'); await p.drag([[760, 600], [920, 690]]); await p.key('Enter'); await p.type(T.api); await p.key('Escape');
  await p.click('#dock [data-t=arrow]'); await p.drag([[580, 645], [772, 645]]); await p.hold(300);
  const rel = await p.rectText('#styles .rel', T.rel); await p.click(rel.cx, rel.cy); await p.hold(500);
  rec.mark('boxesDone');
  rec.say(C.pen);
  await p.click('#dock [data-t=pen]'); await p.click('#styles [data-c="1"]');
  const k = await b.box(T.cook); await p.drag(wobble(k.cx, k.cy + 4, k.w / 2 + 20, k.h / 2 + 8), { stepLen: 12 });
  await p.drag([[k.x + k.w + 60, k.cy + 70], [k.x + k.w + 46, k.cy + 52], [k.x + k.w + 30, k.cy + 30]], { stepLen: 6 });
  await p.drag([[k.x + k.w + 48, k.cy + 30], [k.x + k.w + 30, k.cy + 28], [k.x + k.w + 34, k.cy + 46]], { stepLen: 6 });
  await p.hold(500);
  rec.say(C.words);
  await p.click('#notes'); await p.type(T.note); await p.hold(500);
  await p.move(1040, 470); await still(rec, 'draw');
  rec.mark('drawn');
  rec.say(C.reads);
  await p.click('#tabs [data-tab=preview]'); await p.hold(900);
  const pv = await p.rect('#preview'); await p.wheel(pv.cx, pv.cy, 330, { steps: 10 }); await p.hold(1500);
  await p.move(pv.x - 60, pv.cy + 120); await still(rec, 'reads');
  rec.mark('read');
  rec.say(C.hand);
  await p.click('#send'); await p.hold(300); await sleep(900); await p.hold(2200);
  await p.move(1300, 760); await still(rec, 'sent');
});

// ---- 2. the agent draws, you stamp ------------------------------------------------------------
await scene('reply', { args: ['--ask', T.askReply], seed: T.seed }, async (b, p, rec) => {
  await p.rawMove(1020, 560);
  rec.say(C.agent); await p.hold(2600);
  await still(rec, 'tour');
  rec.say(C.tour);
  await p.click('#tourNext'); await p.hold(1400);
  await p.click('#tourNext'); await p.hold(1400);
  await p.click('#tourEnd'); await p.hold(700);
  await p.move(1040, 520); await still(rec, 'map');
  rec.mark('toured');
  rec.say(C.stamp);
  let k = await b.box(T.fuzzy); await p.click(k.cx, k.cy); await p.hold(300);
  await p.click('#fab [data-st=q]'); await p.hold(700);
  k = await b.box(T.share); await p.click(k.cx, k.cy); await p.hold(300);
  await p.click('#fab [data-st=no]'); await p.hold(700);
  k = await b.box(T.cook); await p.click(k.cx, k.cy); await p.hold(300);
  await p.click('#fab [data-st=bang]'); await p.hold(500);
  await still(rec, 'stamp');
  rec.say(C.noteCap);
  await p.click('#fab [data-x=cm]'); await p.hold(300); await p.type(T.cookNote); await p.hold(600);
  await still(rec, 'note');
  await p.click('#cmOk'); await p.hold(500);
  rec.mark('stamped');
  rec.say(C.pick);
  k = await b.box(T.optB); await p.click(k.cx, k.cy); await p.hold(300);
  await p.click('#fab [data-st=ok]'); await p.hold(900);
  await p.click(150, 560); await p.hold(400);
  await p.move(1040, 470); await still(rec, 'replied');
  rec.mark('picked');
  rec.say(C.changed);
  await p.click('#tabs [data-tab=preview]'); await p.hold(2600);
  const pv = await p.rect('#preview'); await p.move(pv.x - 60, pv.cy + 160); await still(rec, 'changed');
  rec.mark('read');
  rec.say(C.hand);
  await p.click('#send'); await p.hold(300); await sleep(900); await p.hold(2000);
});

// ---- 3. a template ----------------------------------------------------------------------------
await scene('template', { args: ['--ask', T.askTpl] }, async (b, p, rec) => {
  rec.say(C.tpl); await p.hold(600);
  await p.click('#dock [data-t=tpl]'); await p.hold(900);
  await still(rec, 'templates');
  await p.click('#tgrid1 > :first-child'); await p.hold(600);
  await p.click(150, 700); await p.hold(300); await p.click('#bFit'); await p.hold(1800);
  await p.move(1080, 600); await still(rec, 'brief');
});
