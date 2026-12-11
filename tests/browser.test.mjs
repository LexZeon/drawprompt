// The board in a real (headless) Chrome or Edge, driven with real mouse and keyboard events.
// Needs Node 22+ (built-in WebSocket) and Chrome or Edge; skipped otherwise, except on CI, where a skip would hide a failure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BRIDGE, NODE_MAJOR, freePort, rmrf, sandbox, sleep, start } from './helpers.mjs';
import { findBrowser, launch } from '../tools/media/cdp.mjs';

const why = typeof WebSocket === 'undefined' ? `Node ${process.versions.node} has no built-in WebSocket (Node 22+ does)` : !findBrowser() ? 'no Chrome or Edge found (set BROWSER_BIN)' : '';
if (why && process.env.CI && NODE_MAJOR >= 22) throw new Error('browser tests cannot run on CI: ' + why);
const skip = why || false;

// a one-shot board for this test, and a browser on it that records every page error
async function board(t, { args = [], width = 1280, height = 800, env, beforeLoad } = {}) {
  const sb = sandbox(t), want = await freePort();
  const cli = start([BRIDGE, '--once', '--no-open', '--port', String(want), '--timeout', '3', '--lang', 'en', ...args], { cwd: sb.proj, env: { ...sb.env, ...env } });
  const url = (await cli.waitFor(/board: (http:\/\/127\.0\.0\.1:\d+\/)/))[1];
  const page = await launch({ width, height, port: await freePort() });
  const errors = [];
  page.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  });
  if (beforeLoad) await beforeLoad(page);
  await page.goto(url);
  for (let i = 0; i < 100 && !(await page.eval('!!(window.drawprompt && document.querySelector("#sendLabel").textContent.trim())')); i++) await sleep(100);
  return {
    sb, cli, page, errors,
    els: () => page.eval('window.drawprompt.state.els.map(e => ({ type: e.type, text: e.text || "" }))'),
    async box(x0, y0, x1, y1, text) { await page.key('r'); await page.drag([[x0, y0], [x1, y1]]); if (text) { await page.key('Enter'); await page.type(text); await page.key('Escape'); } },
    async close() { await page.close(); cli.kill(); await sleep(150); rmrf(sb.root); },
  };
}
const handedOver = async cli => { const r = await Promise.race([cli.done, sleep(10000).then(() => null)]); assert.ok(r, 'the agent did not receive the hand-over within 10 s'); return r; };

test('draw a box, name it, hand it over: the agent gets the picture and the words', { skip }, async () => {
  const b = await board('draw', { args: ['--ask', 'Draw the login page'] });
  try {
    await b.box(400, 300, 640, 440, 'Login form');
    assert.deepEqual(await b.els(), [{ type: 'rect', text: 'Login form' }]);
    await b.page.click('#send');
    const r = await handedOver(b.cli);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^DRAWPROMPT_RESULT/);
    assert.match(r.stdout, /> Agent asked: Draw the login page/);
    assert.match(r.stdout, /Box "Login form"/);
    const png = fs.readFileSync(r.stdout.match(/^image: (.+)$/m)[1].trim());
    assert.equal(png.subarray(1, 4).toString(), 'PNG'); assert.ok(png.length > 2000, 'a real picture, not an empty one');
    assert.equal(JSON.parse(fs.readFileSync(r.stdout.match(/^scene: (.+)$/m)[1].trim(), 'utf8')).els.length, 1);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('saving a draft fails (a read-only sandbox): the hand-over still reaches the agent', { skip }, async () => {
  let failed = 0, downloads = 0;
  const b = await board('savefail', {
    args: ['--ask', 'Sketch it'],
    async beforeLoad(page) {   // every save answers 500, the way a board in a read-only sandbox did before 0.3.0
      await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/drafts/*', requestStage: 'Request' }, { urlPattern: '*/api/state', requestStage: 'Request' }] });
      await page.send('Browser.setDownloadBehavior', { behavior: 'deny', eventsEnabled: true });
      page.on(m => {
        if (m.method === 'Browser.downloadWillBegin') downloads++;
        if (m.method !== 'Fetch.requestPaused') return;
        const { requestId, request } = m.params;
        if (request.method === 'GET') return page.send('Fetch.continueRequest', { requestId }).catch(() => {});
        failed++;
        page.send('Fetch.fulfillRequest', { requestId, responseCode: 500, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from('{"ok":false,"error":"EROFS: read-only file system"}').toString('base64') }).catch(() => {});
      });
    },
  });
  try {
    await b.box(380, 280, 620, 420, 'Header');
    for (let i = 0; i < 40 && !failed; i++) await sleep(100);
    assert.ok(failed > 0, 'the page tried to save and was refused');
    await b.page.click('#send');
    const r = await handedOver(b.cli);
    assert.equal(r.code, 0); assert.match(r.stdout, /Box "Header"/);
    assert.equal(downloads, 0, 'no download instead of the hand-over');
  } finally { await b.close(); }
});

test('a 320-pixel-wide browser pane: the panel opens and its hand-over button is on screen and works', { skip }, async () => {
  const b = await board('narrow', { width: 320, height: 640, args: ['--ask', 'Sketch it'] });
  try {
    const reach = sel => b.page.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return { inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > 40, onTop: !!document.elementFromPoint(x, y)?.closest(${JSON.stringify(sel)}) }; })()`);
    await b.box(110, 300, 280, 420, 'Card');
    assert.deepEqual(await b.els(), [{ type: 'rect', text: 'Card' }]);
    assert.deepEqual(await reach('#openPanel'), { inside: true, onTop: true }, 'the button that opens the panel');
    await b.page.click('#openPanel'); await sleep(400);
    assert.deepEqual(await reach('#send'), { inside: true, onTop: true }, 'the hand-over button');
    await b.page.click('#send');
    const r = await handedOver(b.cli);
    assert.equal(r.code, 0);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('every language: the page switches without errors and the hand-over button has a label', { skip }, async () => {
  const b = await board('langs');
  try {
    const labels = {};
    for (const lang of ['zh', 'en', 'ja', 'ko', 'es']) {
      labels[lang] = await b.page.eval(`(window.drawprompt.setLang(${JSON.stringify(lang)}), [document.documentElement.lang, document.querySelector('#sendLabel').textContent.trim()])`);
      assert.ok(labels[lang][1].length > 1, lang + ': empty label');
    }
    assert.equal(new Set(Object.values(labels).map(x => x[1])).size, 5, 'five different labels: ' + JSON.stringify(labels));
    assert.equal(labels.zh[0], 'zh-CN');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('a big map (331 nodes) loads fast and pans smoothly', { skip }, async () => {
  const lines = ['Big project'];
  for (let i = 1; i <= 30; i++) { lines.push(`  Area ${i}`); for (let j = 1; j <= 10; j++) lines.push(`    Item ${i}.${j}`); }
  const sb0 = sandbox('seed'), seed = path.join(sb0.root, 'seed.json');
  fs.writeFileSync(seed, JSON.stringify({ mindmap: lines.join('\n'), layout: 'right' }));
  const t0 = Date.now();
  const b = await board('big', { args: ['--seed', seed, '--ask', 'Big map'] });
  try {
    let n = 0; for (let i = 0; i < 150 && n < 331; i++) { n = await b.page.eval('window.drawprompt.state.els.filter(e => e.type === "node").length'); if (n < 331) await sleep(100); }
    const loadMs = Date.now() - t0;
    assert.equal(n, 331);
    await b.page.eval(`window.__frames = []; (function tick(t) { window.__frames.push(t); if (window.__frames.length < 400) requestAnimationFrame(tick); })(performance.now()); 1`);
    for (let i = 0; i < 30; i++) { await b.page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: 0, deltaY: i < 15 ? 60 : -60 }); await sleep(25); }
    await sleep(300);
    const gaps = await b.page.eval('window.__frames.slice(1).map((t, i) => t - window.__frames[i])');
    const sorted = [...gaps].sort((x, y) => x - y), p95 = sorted[Math.floor(sorted.length * 0.95)];
    console.log(`# big map: ${n} nodes on screen ${loadMs} ms after start; while panning ${gaps.length} frames, 95% within ${p95.toFixed(1)} ms, slowest ${sorted.at(-1).toFixed(1)} ms`);
    assert.ok(loadMs < 15000, `took ${loadMs} ms to show the map`);
    assert.ok(p95 < 100, `panning is choppy: 95th percentile frame ${p95.toFixed(1)} ms`);
    await b.page.click('#send');
    const r = await handedOver(b.cli);
    assert.equal(r.code, 0); assert.match(r.stdout, /Item 30\.10/);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); rmrf(sb0.root); }
});
