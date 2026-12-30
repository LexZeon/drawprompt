// The board in a real (headless) Chrome or Edge, driven with real mouse and keyboard events.
// Needs Node 22+ (built-in WebSocket) and Chrome or Edge; skipped otherwise, except on CI, where a skip would hide a failure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BRIDGE, NODE_MAJOR, SKILL, freePort, rmrf, run, sandbox, sleep, start, stopBoard } from './helpers.mjs';
import { findBrowser, launch } from '../tools/media/cdp.mjs';

const why = typeof WebSocket === 'undefined' ? `Node ${process.versions.node} has no built-in WebSocket (Node 22+ does)` : !findBrowser() ? 'no Chrome or Edge found (set BROWSER_BIN)' : '';
if (why && process.env.CI && NODE_MAJOR >= 22) throw new Error('browser tests cannot run on CI: ' + why);
const opts = { skip: why || false, timeout: 300000 };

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

test('draw a box, name it, hand it over: the agent gets the picture and the words', opts, async () => {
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

test('saving a draft fails (a read-only sandbox): the hand-over still reaches the agent', opts, async () => {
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

test('a 320-pixel-wide browser pane: the panel opens and its hand-over button is on screen and works', opts, async () => {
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

test('every language: the page switches without errors and the hand-over button has a label', opts, async () => {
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

test('screen readers and keyboard: every control has a name in every language; Tab, Enter and the mouse all work', opts, async () => {
  const b = await board('a11y');
  try {
    for (const lang of ['zh', 'en', 'ja', 'ko', 'es']) {
      const unnamed = await b.page.eval(`(window.drawprompt.setLang(${JSON.stringify(lang)}), [...document.querySelectorAll('button, input:not([type=file]), textarea, select, canvas')]
        .filter(e => e.getClientRects().length || e.id === 'editor' || e.id === 'board')
        .filter(e => /^[\x21-\x7e]?$/.test((e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') || e.textContent || '').trim()))   // nothing, or a bare key letter
        .map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + JSON.stringify(e.dataset)))`);
      assert.deepEqual(unnamed, [], lang + ': controls without a name');
    }
    const names = await b.page.eval(`(window.drawprompt.setLang('ja'), ['[data-t=rect]', '#bUndo', '#bHide', '#bTheme'].map(s => document.querySelector(s).getAttribute('aria-label')))`);
    assert.match(names[0], /\(R\)$/, 'a tool says its key: ' + names[0]);
    assert.ok(names.every(n => n && !/^[\x00-\x7f]*$/.test(n.replace(/\(R\)|Ctrl\+Shift\+Z|Ctrl\+Z/g, ''))), 'names follow the language: ' + names.join(' | '));
    await b.page.eval(`window.drawprompt.setLang('en'), 1`);
    // with the mouse: click the box tool, draw, Enter still starts typing into the box (the clicked button does not take the Enter)
    await b.page.click('[data-t=rect]'); await b.page.drag([[420, 300], [640, 420]]);
    await b.page.key('Enter'); await b.page.type('Mouse'); await b.page.key('Escape');
    assert.deepEqual(await b.els(), [{ type: 'rect', text: 'Mouse' }]);
    // with the keyboard only: Tab reaches the tools, Enter picks one, and the focused button shows a ring
    await b.page.click(700, 650); await b.page.key('Escape');
    let at = ''; for (let i = 0; i < 40 && at !== 'ellipse'; i++) { await b.page.key('Tab', { code: 'Tab', vk: 9 }); at = await b.page.eval('document.activeElement.dataset.t || ""'); }
    assert.equal(at, 'ellipse', 'Tab reaches the ellipse tool');
    assert.equal(await b.page.eval('getComputedStyle(document.activeElement).outlineStyle'), 'solid', 'a focus ring');
    await b.page.key('Enter', { code: 'Enter', vk: 13, text: '\r' });
    assert.equal(await b.page.eval('document.querySelector("[data-t=ellipse]").classList.contains("on")'), true, 'Enter on the focused tool picks it');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('dark mode: follows the system, the button cycles it, and the agent still gets a light picture', opts, async () => {
  const b = await board('dark', { args: ['--ask', 'Sketch it'], beforeLoad: page => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }) });
  try {
    const theme = () => b.page.eval(`[document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor, document.querySelector('#bTheme').dataset.tip]`);
    const first = await theme();
    assert.equal(first[0], 'dark'); assert.equal(first[2], 'themeAuto');
    const [r, g, bl] = first[1].match(/\d+/g).map(Number); assert.ok(r + g + bl < 150, 'the page is dark: ' + first[1]);
    const seen = [];
    for (let i = 0; i < 3; i++) { await b.page.click('#bTheme'); await sleep(150); const t = await theme(); seen.push(t[2] + ':' + t[0]); }
    assert.deepEqual(seen, ['themeDark:dark', 'themeLight:light', 'themeAuto:dark'], 'auto → dark → light → auto');
    assert.equal(await b.page.eval(`localStorage.getItem('drawprompt:theme')`), '"auto"');
    await b.box(400, 300, 640, 440, 'Dark box');
    await b.page.click('#send');
    const res = await handedOver(b.cli);
    assert.equal(res.code, 0); assert.match(res.stdout, /Box "Dark box"/);
    const png = fs.readFileSync(res.stdout.match(/^image: (.+)$/m)[1].trim()).toString('base64');
    const corner = await b.page.eval(`new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); ok([...x.getImageData(3, 3, 1, 1).data]); }; im.src = 'data:image/png;base64,${png}'; })`);
    assert.ok(corner[0] + corner[1] + corner[2] > 600, 'the picture the agent reads is light: ' + corner);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('a big map (331 nodes) loads fast, pans and zooms smoothly, and is laid out again at once', opts, async () => {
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
    for (let i = 0; i < 30; i++) { await b.page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: 0, deltaY: i < 15 ? 60 : -60, modifiers: i % 10 < 5 ? 8 : 0 }); await sleep(25); }   // with Shift it moves the canvas, without it zooms
    await sleep(300);
    const gaps = await b.page.eval('window.__frames.slice(1).map((t, i) => t - window.__frames[i])');
    const sorted = [...gaps].sort((x, y) => x - y), p95 = sorted[Math.floor(sorted.length * 0.95)];
    console.log(`# big map: ${n} nodes on screen ${loadMs} ms after start; while moving and zooming ${gaps.length} frames, 95% within ${p95.toFixed(1)} ms, slowest ${sorted.at(-1).toFixed(1)} ms`);
    assert.ok(loadMs < 15000, `took ${loadMs} ms to show the map`);
    assert.ok(p95 < 100, `moving is choppy: 95th percentile frame ${p95.toFixed(1)} ms`);
    const ms = await b.page.eval(`(() => { const d = window.drawprompt, t0 = performance.now(); d.applyPush({ add: { under: 'Area 7', mindmap: 'One\\nTwo\\nThree' } }); const t1 = performance.now(); d.tidyAll(); return [t1 - t0, performance.now() - t1].map(Math.round); })()`);
    console.log(`# big map: an update takes ${ms[0]} ms, tidying up ${ms[1]} ms`); assert.ok(ms[0] < 1500 && ms[1] < 1500, 'layout is slow: ' + ms);
    await b.page.click('#send');
    const r = await handedOver(b.cli);
    assert.equal(r.code, 0); assert.match(r.stdout, /Item 30\.10/);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); rmrf(sb0.root); }
});

test('shared board: the agent updates a map the user is not looking at; it lands at once, --read shows it, a link switches maps', opts, async () => {
  const sb = sandbox('offscreen'), port = await freePort();
  const dp = (args, input) => run([BRIDGE, '--port', String(port), '--no-open', '--lang', 'en', ...args], { cwd: sb.proj, env: sb.env, input, timeout: 30000 });
  fs.writeFileSync(path.join(sb.root, 'map.json'), JSON.stringify({ mindmap: 'Shop\n  [doing] Checkout\n    Card form\n  [todo] Search', layout: 'right' }));
  fs.writeFileSync(path.join(sb.root, 'plan.json'), JSON.stringify({ mindmap: 'Plan\n  A first\n  B first', layout: 'down' }));
  let page;
  try {
    assert.equal((await dp(['--live', '--map', '--seed', path.join(sb.root, 'map.json'), '--ask', 'The shop'])).code, 0);
    page = await launch({ width: 1000, height: 650, port: await freePort() });
    const errors = [];
    page.on(m => {
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));   // a failed request (a 404) shows up here
    });
    await page.send('Log.enable');
    await page.goto(`http://127.0.0.1:${port}/`);
    const nodes = () => page.eval('window.drawprompt.state.els.filter(e => e.type === "node").map(e => e.text)');
    for (let i = 0; i < 60 && !(await nodes()).includes('Checkout'); i++) await sleep(100);
    assert.equal(await page.eval('document.querySelector("#panel").classList.contains("hide")'), true, 'a live map in a 1000 px pane starts with the side panel folded');
    for (const w of [330, 600, 820, 821, 836, 900, 1000, 1300]) for (const open of [false, true]) {   // the card at the top holds its reply row in every pane width, panel open or folded
      await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: 650, deviceScaleFactor: 1, mobile: false });
      const out = await page.eval(`(() => { const p = document.querySelector('#panel'); if (p.classList.contains('hide') === ${open}) document.querySelector(${open} ? '#openPanel' : '#bHide').click();
        const c = document.querySelector('#ask').getBoundingClientRect(); return [...document.querySelectorAll('#reply input, #reply button')].filter(e => { const r = e.getBoundingClientRect(); return r.left < c.left || r.right > c.right || r.width < 28; }).map(e => e.id); })()`);
      assert.deepEqual(out, [], `reply row inside its card at ${w} px, panel ${open ? 'open' : 'folded'}`);
    }
    await page.eval('document.querySelector("#bHide").click()');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 650, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    const homeId = await page.eval('window.drawprompt.draft.id');
    assert.equal((await dp(['--live', '--seed', path.join(sb.root, 'plan.json'), '--ask', 'Which first?'])).code, 0);
    for (let i = 0; i < 60 && !(await nodes()).includes('Plan'); i++) await sleep(100);
    const up = await dp(['--update', '-'], JSON.stringify({ map: 'home', state: { Checkout: 'done' }, add: { under: 'Search', mindmap: '[new] Filters' }, focus: 'Filters' }));
    assert.equal(up.code, 0, up.stderr); assert.match(up.stdout, /DRAWPROMPT_UPDATED sent on the home map: .* in the background/);
    const notice = () => page.eval('document.querySelector("#toast").classList.contains("show") ? document.querySelector("#toastMsg").textContent : ""');
    for (let i = 0; i < 60 && !/Shop/.test(await notice()); i++) await sleep(100);
    assert.match(await notice(), /Shop/, 'the notice names the map by its title, not the folder');
    await page.eval('window.drawprompt.tip1("test", "A first-time tip")'); await sleep(1800);
    assert.match(await notice(), /Shop/, 'a first-time tip does not cover a notice that has a button');
    assert.ok((await nodes()).includes('Plan'), 'the user stays on the page they are looking at');
    const rd = await dp(['--read', 'home']);
    assert.equal(rd.code, 0, rd.stderr);
    assert.match(rd.stdout, /DRAWPROMPT_READ home map {2}\(live: as it is now; the user is looking at another canvas\)/);
    assert.match(rd.stdout, /Checkout \[done\]/); assert.match(rd.stdout, /Filters \[new\]/);
    const png = fs.readFileSync(rd.stdout.match(/^image: (.+)$/m)[1].trim()); assert.equal(png.subarray(1, 4).toString(), 'PNG');
    const st = await dp(['--status']); assert.doesNotMatch(st.stdout, /waiting until/, 'nothing is left waiting');
    await page.eval('document.querySelector("#toast").classList.remove("show")');
    for (let i = 0; i < 70 && !/first-time tip/.test(await notice()); i++) await sleep(100);
    assert.match(await notice(), /first-time tip/, 'the tip comes once the notice is gone');
    await page.eval('location.hash = "#map/"');
    for (let i = 0; i < 40 && (await page.eval('window.drawprompt.draft.id')) !== homeId; i++) await sleep(100);
    assert.equal(await page.eval('window.drawprompt.draft.id'), homeId, 'the address #map/ opens the home map');
    assert.ok((await nodes()).includes('Filters'));
    await sleep(700); assert.equal(await page.eval('window.drawprompt.draft.show || null'), null, 'the spot the agent sent while the user was away is shown on arrival');
    assert.deepEqual(errors, []);
  } finally { try { await page?.close(); } catch {} await stopBoard(sb); rmrf(sb.root); }
});

test('structures mix: a tree carries a mind-map branch and the other way round; the user flips a branch; the text says where', opts, async () => {
  const sb0 = sandbox('mixseed'), seed = path.join(sb0.root, 'seed.json');
  fs.writeFileSync(seed, JSON.stringify({ mindmap: '[tree] Product\n  Web\n    Login\n  [mindmap] API\n    Users\n    Orders\n  Ops\nPlan\n  Research\n  [tree] Build\n    Front\n    Back\n  Ship' }));
  const b = await board('mixed', { args: ['--seed', seed, '--ask', 'Mixed'] });
  try {
    for (let i = 0; i < 60 && !(await b.page.eval('window.drawprompt.state.els.some(e => e.text === "Ship")')); i++) await sleep(100);
    const pos = () => b.page.eval(`Object.fromEntries(window.drawprompt.state.els.filter(e => e.type === 'node').map(e => [e.parent ? (window.drawprompt.state.els.find(p => p.id === e.parent).text + '/' + e.text) : e.text, [e.x, e.y]]))`);
    let p = await pos();
    assert.ok(p['Product/Web'][1] > p.Product[1] + 30 && p['Web/Login'][1] > p['Product/Web'][1] + 30, 'the tree grows down');
    assert.ok(p['API/Users'][0] > p['Product/API'][0] + 40 && p['API/Orders'][1] > p['API/Users'][1], 'its API branch grows right, as a mind map');
    assert.ok(p['API/Users'][1] >= p['Product/API'][1] - 5, 'a mind-map branch in a tree fans out downwards, not back up into the tree');
    assert.ok(p['Build/Front'][1] > p['Plan/Build'][1] + 30 && p['Build/Back'][0] > p['Build/Front'][0], 'the mind map\'s Build branch is a tree');
    assert.ok(p['Build/Front'][0] >= p['Plan/Build'][0] - 1, 'a tree branch in a mind map starts at its node, not back towards the root');
    const md = await b.page.eval('window.drawprompt.toMarkdown()');
    assert.match(md, /^- Product \(tree, branching down\)$/m); assert.match(md, /^ {2}- API \(mind map, branching right\)$/m);
    assert.match(md, /^- Plan \(mind map, branching right\)$/m); assert.match(md, /^ {2}- Build \(tree, branching down\)$/m);
    assert.match(md, /^ {2}- Web$/m, 'a branch that grows like the rest says nothing');
    // the user selects API and turns its branch into a tree with the button on the floating bar
    const cam = await b.page.eval('window.drawprompt.cam'), [ax, ay] = p['Product/API'];
    await b.page.click((ax + 14) * cam.z + cam.x, ay * cam.z + cam.y);
    for (let i = 0; i < 30 && !(await b.page.rect('#fab [data-a="layDown"]')); i++) await sleep(100);
    assert.match(await b.page.eval('document.querySelector(\'#fab [data-a="layDown"]\').title'), /branch under this node/);
    await b.page.click('#fab [data-a="layDown"]');
    p = await pos();
    assert.ok(p['API/Users'][1] > p['Product/API'][1] + 30, 'after the click, API\'s branch grows down');
    assert.equal(await b.page.eval('window.drawprompt.state.els.find(e => e.text === "API").layout || ""'), '', 'a branch that now grows like its tree drops its own setting');
    // the agent turns Build back into a mind-map branch, and the outline the user types in keeps every direction
    await b.page.eval(`window.drawprompt.applyPush({ layout: { Build: 'mindmap' } })`);
    p = await pos(); assert.ok(p['Build/Front'][0] > p['Plan/Build'][0] + 40, 'the agent\'s update switched the branch');
    await b.page.eval(`window.drawprompt.applyPush({ layout: { Build: 'tree' } })`);
    const outline = await b.page.eval(`(() => { document.querySelector('[data-tab="outline"]').click(); return document.querySelector('#outline').value; })()`);
    assert.match(outline, /^\[tree\] Product$/m); assert.match(outline, /^ {2}\[tree\] Build$/m);
    const dirs = () => b.page.eval('JSON.stringify(window.drawprompt.state.els.filter(e => e.type === "node").map(e => [e.text, e.layout || ""]))');
    const before = await dirs(); await b.page.eval(`window.drawprompt.applyOutline(document.querySelector('#outline').value)`);
    assert.equal(await dirs(), before, 'applying the outline unchanged keeps the directions');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); rmrf(sb0.root); }
});

test('sub-maps: one opens from the node that already links to it, a missing one says so; the agent removes and redraws; every map has its own address', opts, async () => {
  const sb = sandbox('submaps'), port = await freePort();
  const dp = (args, input) => run([BRIDGE, '--port', String(port), '--no-open', '--lang', 'en', ...args], { cwd: sb.proj, env: sb.env, input, timeout: 30000 });
  const f = (name, obj) => { const p = path.join(sb.root, name); fs.writeFileSync(p, JSON.stringify(obj)); return p; };
  const home = f('home.json', { mindmap: 'Pet app\n  Stage, models and motion (done 42 · ideas 38) >> 舞台\n  Voice' });
  const stage = f('stage.json', { mindmap: '舞台\n  Full screen Unbound >> 舞台/全屏\n  Motion assets' });
  let page;
  try {
    assert.equal((await dp(['--live', '--map', '--seed', home, '--ask', 'The app'])).code, 0);
    page = await launch({ width: 1200, height: 760, port: await freePort() });
    const errors = []; page.on(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    await page.goto(`http://127.0.0.1:${port}/`);
    const texts = () => page.eval('window.drawprompt.state.els.filter(e => e.type === "node").map(e => e.text)');
    for (let i = 0; i < 60 && !(await texts()).includes('Voice'); i++) await sleep(100);
    let r = await dp(['--submap', '舞台', '--seed', stage]);
    assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /opens from the node "Stage, models and motion \(done 42 · ideas 38\)" there, which already linked to it; nothing was added/);
    assert.match(r.stdout, /^link: http:\/\/127\.0\.0\.1:\d+\/#map\/%E8%88%9E%E5%8F%B0$/m);
    r = await dp(['--submap', '舞台/全屏', '--seed-text', 'Full screen\n  Window']);
    assert.match(r.stdout, /opens from the node "Full screen Unbound" there, which already linked to it/, 'also when the map above has not been opened yet: its seed says so');
    r = await dp(['--submap', '舞台/素材', '--seed-text', 'Assets\n  Expressions']);
    assert.match(r.stdout, /No node there linked to it, so a new node "素材" was added there to open it/);
    await sleep(800);
    assert.deepEqual((await texts()).filter(t => /舞台|Stage/.test(t)), ['Stage, models and motion (done 42 · ideas 38)'], 'no second node on the home map');
    // the map above was never opened, but the browser is: --read pictures it, with the links in place and nothing doubled
    r = await dp(['--read', '舞台']);
    assert.match(r.stdout, /live: as it is now/); assert.match(r.stdout, /^image: /m);
    assert.equal((r.stdout.match(/Full screen Unbound/g) || []).length, 1); assert.match(r.stdout, /- 素材/);
    // the agent takes its own mistake away, then redraws the whole map
    r = await dp(['--update', '-'], JSON.stringify({ map: '舞台', remove: ['素材'] }));
    assert.equal(r.code, 0, r.stderr);
    r = await dp(['--read', '舞台']); assert.doesNotMatch(r.stdout, /- 素材/);
    r = await dp(['--submap', '舞台', '--seed-text', '舞台\n  Full screen Unbound >> 舞台/全屏\n  Lighting', '--replace']);
    assert.match(r.stdout, /DRAWPROMPT_SUBMAP "舞台" redrawn from your seed/);
    r = await dp(['--read', '舞台']); assert.match(r.stdout, /Lighting/); assert.doesNotMatch(r.stdout, /Motion assets/);
    // a map's own address opens it, Chinese path and all
    await page.eval('location.hash = "#map/%E8%88%9E%E5%8F%B0/%E5%85%A8%E5%B1%8F"');
    for (let i = 0; i < 40 && !(await texts()).includes('Window'); i++) await sleep(100);
    assert.ok((await texts()).includes('Window'), 'the address #map/舞台/全屏 opened that map');
    assert.deepEqual(errors, []);
  } finally { try { await page?.close(); } catch {} await stopBoard(sb); rmrf(sb.root); }
});

test('a map the page is still saving: the agent adds a sub-map, and the map is neither replaced nor given a second node', opts, async () => {
  // a slow computer: the page has taken what the agent queued but its draft is not on disk yet (here every save waits 1.5 s)
  const sb = sandbox('saving'), port = await freePort();
  const dp = args => run([BRIDGE, '--port', String(port), '--no-open', '--lang', 'en', ...args], { cwd: sb.proj, env: sb.env, timeout: 30000 });
  const home = path.join(sb.root, 'home.json'); fs.writeFileSync(home, JSON.stringify({ mindmap: 'Pet app\n  Stage >> 舞台\n  Voice' }));
  let page;
  try {
    assert.equal((await dp(['--live', '--map', '--seed', home, '--ask', 'The app'])).code, 0);
    page = await launch({ width: 1200, height: 760, port: await freePort() });
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/drafts/*', requestStage: 'Request' }] });
    page.on(m => { if (m.method === 'Fetch.requestPaused') { const r = m.params; setTimeout(() => page.send('Fetch.continueRequest', { requestId: r.requestId }).catch(() => {}), r.request.method === 'GET' ? 0 : 1500); } });
    await page.goto(`http://127.0.0.1:${port}/`);
    const texts = () => page.eval('window.drawprompt.state.els.filter(e => e.type === "node").map(e => e.text)');
    for (let i = 0; i < 60 && !(await texts()).includes('Voice'); i++) await sleep(100);
    const r = await dp(['--submap', '舞台', '--seed-text', '舞台\n  Lights']);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /opens from the node "Stage" there, which already linked to it; nothing was added/);
    await sleep(2500);
    assert.deepEqual((await texts()).filter(t => /Stage|舞台/.test(t)), ['Stage'], 'no second node');
    const h = await dp(['--read', 'home']); assert.match(h.stdout, /Voice/, 'the home map is still the one the agent drew, not a new folder outline');
  } finally { try { await page?.close(); } catch {} await stopBoard(sb); rmrf(sb.root); }
});

// ---------- no work is lost ----------
const nodeTexts = p => p.eval('window.drawprompt.state.els.filter(e => e.type === "node").map(e => e.text)');
const until = async (f, ms = 6000) => { for (const end = Date.now() + ms; ;) { const r = await f(); if (r || Date.now() > end) return r; await sleep(100); } };
const said = p => p.eval('document.querySelector("#toast").classList.contains("show") ? document.querySelector("#toastMsg").textContent : ""');
const watch = (page, errors) => page.on(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });

test('two browsers change one map at the same moment, and one of them while the board is away: nobody loses anything', opts, async () => {
  const sb = sandbox('both'), port = await freePort(), url = `http://127.0.0.1:${port}/`, errors = [];
  const dp = args => run([BRIDGE, '--port', String(port), '--no-open', '--lang', 'en', ...args], { cwd: sb.proj, env: sb.env, timeout: 30000 });
  let A, B;
  try {
    assert.equal((await dp(['--live', '--map', '--seed-text', 'Shop\n  Search\n  Checkout\n  Old idea'])).code, 0);
    A = await launch({ width: 1200, height: 760, port: await freePort() }); B = await launch({ width: 1200, height: 760, port: await freePort() }); watch(A, errors); watch(B, errors);
    await A.goto(url); await until(async () => (await nodeTexts(A)).includes('Checkout')); await sleep(800);
    await B.goto(url); await until(async () => (await nodeTexts(B)).includes('Checkout')); await sleep(800);
    const id = await A.eval('window.drawprompt.draft.id'), disk = async () => JSON.parse(fs.readFileSync(path.join(sb.drafts, id + '.json'), 'utf8')), words = async () => (await disk()).els.filter(e => e.type === 'node').map(e => e.text).sort();
    const push = (p, op) => p.eval(`window.drawprompt.applyPush(${JSON.stringify(op)})`), drafts = () => fs.readdirSync(sb.drafts).filter(f => f.endsWith('.meta.json')).length, n0 = drafts();
    const agree = async want => { want = [...want].sort(); const ok = await until(async () => { const all = [await nodeTexts(A), await nodeTexts(B)].map(x => x.sort().join()); return all[0] === want.join() && all[1] === want.join() && (await words()).join() === want.join(); }, 9000); assert.ok(ok, JSON.stringify({ want, A: await nodeTexts(A), B: await nodeTexts(B), disk: await words() })); };

    // within the same half second: both add, one deletes
    await Promise.all([push(A, { add: { under: 'Search', mindmap: 'From A' }, remove: ['Old idea'] }), push(B, { add: { under: 'Checkout', mindmap: 'From B' } })]);
    await agree(['Shop', 'Search', 'Checkout', 'From A', 'From B']);
    const boxes = await A.eval('window.drawprompt.state.els.filter(e => e.type === "node").map(e => e.y)'); assert.equal(new Set(boxes.map(Math.round)).size > 2, true, 'laid out again');
    assert.equal(drafts(), n0, 'no second version when nothing contradicts');

    // the same words, differently: one stays, the other is kept as a draft and said so
    const write = (p, from, to) => p.eval(`(() => { const d = window.drawprompt, e = d.state.els.find(e => e.text === ${JSON.stringify(from)}); e.text = ${JSON.stringify(to)}; d.applyPush({ state: { [${JSON.stringify(to)}]: 'doing' } }); })()`);
    await Promise.all([write(A, 'Checkout', 'Pay by card'), write(B, 'Checkout', 'Pay on delivery')]);
    const told = await until(async () => /Another tab changed the same words/.test(await said(A) + await said(B)), 9000); assert.ok(told, 'the user is told');
    const metas = fs.readdirSync(sb.drafts).filter(f => f.endsWith('.meta.json')).map(f => JSON.parse(fs.readFileSync(path.join(sb.drafts, f), 'utf8'))), second = metas.find(m => / \(2\)$/.test(m.title));
    assert.ok(second, 'the other version is a draft'); const copy = JSON.parse(fs.readFileSync(path.join(sb.drafts, second.id + '.json'), 'utf8')).els.map(e => e.text);
    const there = [...await words(), ...copy]; assert.ok(there.includes('Pay by card') && there.includes('Pay on delivery'), 'both wordings exist: ' + there);

    // the board goes away; A draws on and is closed; B changes the map when the board is back; then A opens again
    await sleep(1500); await dp(['--stop']); await sleep(300);
    await push(A, { add: { under: 'Search', mindmap: 'Drawn offline' } }); await sleep(1200);
    assert.ok(await A.eval('!document.querySelector("#saved").classList.contains("bad")'), 'this browser has it: no alarm');
    await A.goto('about:blank');
    assert.equal((await dp(['--live'])).code, 0);
    await until(async () => (await B.eval('fetch("/api/ping", { method: "GET" }).then(() => 1, () => 0)')) === 1, 8000); await sleep(3500);
    await push(B, { add: { under: 'Search', mindmap: 'Added meanwhile' } }); await until(async () => (await words()).includes('Added meanwhile'));
    await A.goto(url);
    const all = await until(async () => { const w = await words(); return w.includes('Drawn offline') && w.includes('Added meanwhile') && (await nodeTexts(A)).includes('Drawn offline') && (await nodeTexts(B)).includes('Drawn offline'); }, 12000);
    assert.ok(all, JSON.stringify({ A: await nodeTexts(A), B: await nodeTexts(B), disk: await words() }));
    assert.deepEqual(errors, []);
  } finally { try { await A?.close(); } catch {} try { await B?.close(); } catch {} await stopBoard(sb); rmrf(sb.root); }
});

test('nothing can be written anywhere: the board says so, keeps the work, offers a copy that opens again, and saves once it can', opts, async () => {
  const b = await board('nowhere', { args: ['--ask', 'Sketch it'], width: 900, height: 700 }), p = b.page;
  try {
    await p.eval(`(() => { const set = Storage.prototype.setItem, f = window.fetch; window.__full = true; window.__saves = 0;
      Storage.prototype.setItem = function (k, v) { if (window.__full) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
      window.fetch = (u, o) => { if (o && o.method === 'PUT') { window.__saves++; if (window.__full) return Promise.resolve(new Response('{"ok":false}', { status: 500 })); } return f(u, o); };
      window.__files = []; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__files.push({ name: this.download, text: fetch(this.href).then(r => r.text()) }); else click.call(this); }; })()`);
    await b.box(300, 300, 540, 420, 'Precious');
    assert.ok(await until(async () => /^Not saved yet/.test(await said(p))), 'it says so');
    assert.equal(await p.eval('document.querySelector("#saved").textContent'), 'Not saved yet');
    assert.ok(await p.eval('(() => { const r = document.querySelector("#toast").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()'), 'the notice fits a narrow pane');
    const leaving = () => p.eval('(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()');
    assert.equal(await leaving(), true, 'closing the page asks first');
    await b.box(560, 300, 700, 420, 'Second'); await sleep(900);   // drawn after the first failed save
    const n = await p.eval('window.__saves'); await sleep(5600); assert.ok(await p.eval('window.__saves') > n, 'it keeps trying without a new edit');
    assert.match(await said(p), /^Not saved yet/, 'and the notice stays');
    await p.click('#toastAct'); await sleep(300);
    const file = await p.eval('window.__files[0].text.then(text => ({ name: window.__files[0].name, text }))');
    assert.match(file.name, /\.drawprompt\.json$/); assert.deepEqual(JSON.parse(file.text).els.map(e => e.text), ['Precious', 'Second']);
    assert.equal(await leaving(), false, 'with a copy taken it no longer asks');
    await b.box(300, 450, 540, 560, 'Third'); assert.ok(await until(async () => /^Not saved yet/.test(await said(p))), 'a later edit is not in that copy: it says so again');
    await p.eval('window.__full = false');
    assert.ok(await until(async () => /saved now/.test(await said(p)), 9000), 'it says when it is saved');
    assert.equal(await p.eval('document.querySelector("#saved").classList.contains("bad")'), false); assert.equal(await leaving(), false);
    const id = await p.eval('window.drawprompt.draft.id');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(b.sb.drafts, id + '.json'), 'utf8')).els.map(e => e.text), ['Precious', 'Second', 'Third']);
    // the copy opens as a draft of its own
    assert.equal(await p.eval(`window.drawprompt.openCopy(new File([${JSON.stringify(file.text)}], 'x.drawprompt.json'))`), true);
    assert.deepEqual((await b.els()).map(e => e.text), ['Precious', 'Second']); assert.notEqual(await p.eval('window.drawprompt.draft.id'), id);
    assert.equal(await p.eval('window.drawprompt.openCopy(new File(["{}"], "x.drawprompt.json"))'), false);
    // a delete the disk did not take is not called deleted
    await p.eval('(() => { const f = window.fetch; window.fetch = (u, o) => o && o.method === "DELETE" ? Promise.reject(new TypeError("gone")) : f(u, o); })()');
    await p.click('#bDrafts'); await sleep(500); await p.eval(`document.querySelector('#drafts [data-del="${id}"]').click()`);
    assert.ok(await until(async () => /^Not deleted/.test(await said(p))), await said(p)); assert.ok(await p.eval(`!!document.querySelector('#drafts [data-del="${id}"]')`), 'it is still in the list');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('the page opened as a file: a second tab of the same browser does not wipe out the first', opts, async () => {
  const page = await launch({ width: 1100, height: 700, port: await freePort() }), errors = []; watch(page, errors);
  try {
    await page.goto(pathToFileURL(path.join(SKILL, 'app', 'index.html')).href); await page.eval('window.drawprompt.setLang("en")');
    await page.eval('window.drawprompt.applyPush({ add: { mindmap: "Plan\\n  One\\n  Two" } })'); await sleep(900);
    const id = await page.eval('window.drawprompt.draft.id');
    // what another tab would have stored: its own node, saved just now
    const other = text => page.eval(`(() => { const k = 'drawprompt:d:${id}', d = JSON.parse(localStorage.getItem(k)), root = d.els.find(e => e.text === 'Plan'); d.els.push({ ...root, id: 'o' + Math.random().toString(36).slice(2), parent: root.id, text: ${JSON.stringify(text)} }); d.by = 'othertab'; d.updated = Date.now() + 5; localStorage.setItem(k, JSON.stringify(d)); return k; })()`);
    await page.eval('window.drawprompt.applyPush({ add: { under: "One", mindmap: "Mine" } })'); await other('Theirs'); await sleep(1200);
    const kept = await page.eval(`JSON.parse(localStorage.getItem('drawprompt:d:${id}')).els.map(e => e.text)`);
    for (const t of ['Plan', 'One', 'Two', 'Mine', 'Theirs']) assert.ok(kept.includes(t), t + ' in ' + kept);
    assert.ok((await nodeTexts(page)).includes('Theirs'), 'and on screen');
    const k = await other('Theirs too'); await page.eval(`dispatchEvent(new StorageEvent('storage', { key: ${JSON.stringify(k)} }))`);
    assert.ok((await nodeTexts(page)).includes('Theirs too'), 'an idle tab follows');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

// ---------- room to look at the drawing ----------
const piles = p => p.eval('window.drawprompt.pileUps()');
const crossed = p => p.eval(`(() => { const E = window.drawprompt.state.els, B = E.filter(e => e.type === 'rect' || e.type === 'ellipse'), out = []; for (const a of E.filter(e => e.type === 'arrow')) { const f = B.find(e => e.id === a.from), t = B.find(e => e.id === a.to); if (!f || !t) continue; const p = [f.x + f.w / 2, f.y + f.h / 2, t.x + t.w / 2, t.y + t.h / 2]; for (const b of B) if (b !== f && b !== t) for (let k = 0; k <= 100; k++) { const x = p[0] + (p[2] - p[0]) * k / 100, y = p[1] + (p[3] - p[1]) * k / 100; if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { out.push(f.text + ' > ' + t.text + ' through ' + b.text); break; } } } return out; })()`);   // arrows that run through a box they have nothing to do with
const centres = p => p.eval(`Object.fromEntries(window.drawprompt.state.els.filter(e => e.type !== 'arrow' && e.type !== 'stroke').map(e => [e.id, [e.x, e.y]]))`);

test('tidy up: an agent\'s updates do not pile up, and one press puts a heap in order by what belongs together', opts, async () => {
  const b = await board('tidy', { width: 1100, height: 760 }), p = b.page, push = op => p.eval(`window.drawprompt.applyPush(${JSON.stringify(op)})`);
  try {
    assert.equal(await p.eval('getComputedStyle(document.querySelector("#bTidy")).display'), 'none', 'an empty canvas has nothing to tidy');
    // three trees that keep growing, and a flow with long names, a loop and a line that skips a step
    await push({ add: { mindmap: 'Shop\n  Search\n    Filters\n  Checkout\nTeam\n  Design\nPlan\n  Week 1' } });
    await push({ add: { flow: [['Open the recipe app', 'Pick a dinner for the whole family'], ['Pick a dinner for the whole family', 'Check what is missing in the kitchen'], ['Check what is missing in the kitchen', 'Shopping list'], ['Shopping list', 'Cook'], ['Open the recipe app', 'Cook'], ['Cook', 'Pick a dinner for the whole family']] } });
    for (const under of ['Search', 'Checkout', 'Design', 'Week 1']) await push({ add: { under, mindmap: Array.from({ length: 6 }, (_, i) => `[new] ${under} item ${i + 1}`).join('\n') } });
    assert.equal(await piles(p), 0, 'what grew pushed its neighbours aside'); assert.deepEqual(await crossed(p), [], 'no arrow runs through a box');
    // an update that names a box already there goes on from that box
    const cook = await p.eval('window.drawprompt.state.els.filter(e => e.text === "Cook").length'); await push({ add: { flow: [['Cook', 'Eat'], ['Cook', 'Freeze the rest']] } });
    assert.equal(cook, 1); assert.equal(await p.eval('window.drawprompt.state.els.filter(e => e.text === "Cook").length'), 1, 'no second box of the same name'); assert.equal(await piles(p), 0);
    // everything on one spot, as a program without coordinates would leave it
    await p.eval('(() => { for (const e of window.drawprompt.state.els) if (e.type !== "arrow") { e.x = 400; e.y = 300; } window.drawprompt.fitView(); })()'); await push({ state: { Cook: 'doing' } });
    assert.ok(await piles(p) > 10); const heap = await centres(p);
    const btn = await p.rect('#bTidy'); assert.ok(btn && btn.w > 100 && btn.h >= 40, 'the button is on screen, and big'); await p.click('#bTidy');
    assert.equal(await piles(p), 0, 'nothing lies on anything'); assert.deepEqual(await crossed(p), [], 'no arrow runs through a box'); assert.match(await said(p), /./);
    const at = await p.eval('Object.fromEntries(window.drawprompt.state.els.filter(e => e.type !== "arrow").map(e => [e.text, [e.x, e.y]]))');
    const flow = ['Open the recipe app', 'Pick a dinner for the whole family', 'Check what is missing in the kitchen', 'Shopping list', 'Cook', 'Eat'], xs = flow.map(k => at[k][0]), ys = flow.map(k => at[k][1]);
    const rising = v => v.every((x, i) => !i || x > v[i - 1]); assert.ok(rising(xs) || rising(ys), 'the steps stand in the order of their arrows: ' + JSON.stringify({ xs, ys }));
    assert.notDeepEqual(await centres(p), heap); const done = await centres(p);
    // everything fits in the window, clear of the button
    const v = await p.eval('(() => { const c = window.drawprompt.cam; return window.drawprompt.state.els.filter(e => e.type !== "arrow").every(e => { const x = e.x * c.z + c.x, y = e.y * c.z + c.y; return x > 0 && y > 0 && x < innerWidth && y < innerHeight; }); })()'); assert.ok(v, 'and all of it is in view');
    // pressing again changes nothing; undo is one step; the shortcut does the same
    assert.equal(await p.eval('window.drawprompt.tidyAll()'), false); assert.deepEqual(await centres(p), done);
    await p.eval('document.querySelector("#bUndo").click()'); assert.deepEqual(await centres(p), heap, 'one undo brings the heap back');
    await p.key('T', { code: 'KeyT', mods: 8 }); assert.equal(await piles(p), 0, 'Shift+T tidies too');
    // flows that skip steps, go back and join again: drawn by an agent, and from a heap
    for (const flow of [[['A', 'B'], ['B', 'C'], ['C', 'D'], ['A', 'D'], ['A', 'C']], [['Draft', 'Review'], ['Review', 'Fix'], ['Fix', 'Review'], ['Review', 'Publish'], ['Publish', 'Draft']], [['User', 'Web'], ['Web', 'API'], ['API', 'DB'], ['API', 'Queue'], ['Queue', 'Worker'], ['Worker', 'DB'], ['Worker', 'Mail'], ['Web', 'CDN'], ['API', 'Cache'], ['Cache', 'DB']]]) {
      await p.eval(`(() => { const d = window.drawprompt; d.state.els = []; d.applySeed(${JSON.stringify({ flow })}); })()`); assert.equal(await piles(p), 0); assert.deepEqual(await crossed(p), [], 'as drawn');
      await p.eval('(() => { for (const e of window.drawprompt.state.els) if (e.type !== "arrow") { e.x = 400; e.y = 300; } window.drawprompt.tidyAll(); })()'); assert.equal(await piles(p), 0); assert.deepEqual(await crossed(p), [], 'from a heap'); assert.equal(await p.eval('window.drawprompt.tidyAll()'), false, 'a second press changes nothing');
    }
    // the agent can ask for it as well
    await p.eval('(() => { for (const e of window.drawprompt.state.els) if (e.type !== "arrow") { e.x = 400; e.y = 300; } })()'); await push({ tidy: true }); assert.equal(await piles(p), 0);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('tidy up keeps what was placed on purpose: every template, pen marks on a node, a box drawn around a branch', opts, async () => {
  const b = await board('tidykeep'), p = b.page;
  try {
    for (const id of ['arch', 'journey', 'flow', 'wire', 'time', 'cmp', 'brief', 'tree', 'study']) {
      await p.eval(`(() => { const s = window.drawprompt.state; s.els = []; document.querySelector('.tcard[data-id="${id}"]').click(); })()`); await sleep(60);
      const a = await centres(p); assert.ok(Object.keys(a).length > 2, id); await p.eval('window.drawprompt.tidyAll()'); const z = await centres(p), [first] = Object.keys(a);
      const bent = Math.max(...Object.keys(a).map(k => Math.hypot(z[k][0] - a[k][0] - z[first][0] + a[first][0], z[k][1] - a[k][1] - z[first][1] + a[first][1]))); assert.ok(bent < 6, `the template "${id}" keeps its shape (moved ${Math.round(bent)})`);
      assert.equal(await p.eval('window.drawprompt.tidyAll()'), false, id + ': a second press changes nothing');
    }
    // a ring around one node and a box around a branch stay with them, when the agent grows the map and when it is tidied
    await p.eval(`(() => { const d = window.drawprompt; d.state.els = []; d.applySeed({ mindmap: 'App\\n  Import\\n    Photo\\n  Cook\\n    Timer\\n    Voice\\n  Server\\n    Sign in\\n    Sync' }); const n = t => d.state.els.find(e => e.text === t), v = n('Voice'), s = n('Server'), a = n('Sign in'), z = n('Sync');
      d.state.els.push({ id: 'ring', type: 'stroke', color: '#c8442f', size: 3, pts: Array.from({ length: 24 }, (_, i) => [v.x + 30 + Math.cos(i / 24 * 6.28) * 55, v.y + Math.sin(i / 24 * 6.28) * 28, .5]) });
      d.state.els.push({ id: 'frame', type: 'rect', x: s.x - 24, y: Math.min(a.y, z.y) - 45, w: a.x + 120 - s.x, h: Math.abs(z.y - a.y) + 90, color: '#2f5d8a', size: 2, seed: 3, text: '', fs: 20 }); })()`);
    const check = async when => {
      const r = await p.eval(`(() => { const E = window.drawprompt.state.els, n = t => E.find(e => e.text === t), v = n('Voice'), f = E.find(e => e.id === 'frame'), pts = E.find(e => e.id === 'ring').pts, m = i => pts.reduce((s, q) => s + q[i], 0) / pts.length; const inside = t => { const e = n(t); return e.x > f.x && e.x < f.x + f.w && e.y > f.y && e.y < f.y + f.h; }; return { off: Math.hypot(m(0) - v.x - 30, m(1) - v.y), mine: ['Server', 'Sign in', 'Sync'].filter(inside), others: ['Import', 'Photo', 'Cook', 'Timer', 'Voice'].filter(inside) }; })()`);
      assert.ok(r.off < 3, `${when}: the ring is still around its node (${r.off})`); assert.deepEqual(r.mine, ['Server', 'Sign in', 'Sync'], when); assert.deepEqual(r.others, [], when);
    };
    await check('at first'); await p.eval(`window.drawprompt.applyPush({ add: { mindmap: 'Cook\\n  Keep screen on\\n  Large type\\nImport\\n  History\\n  Fuzzy match' } })`); await check('after the agent added branches');
    await p.eval('window.drawprompt.tidyAll()'); await check('after tidying'); assert.equal(await piles(p), 0);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('the agent\'s card: closes at its top left, stays closed while the agent only reports, opens for a question it waits on', opts, async () => {
  const sb = sandbox('card'), port = await freePort(), errors = [], dp = (args, input) => run([BRIDGE, '--port', String(port), '--no-open', '--lang', 'en', ...args], { cwd: sb.proj, env: sb.env, input, timeout: 30000 });
  let page, asking;
  try {
    assert.equal((await dp(['--live', '--map', '--seed-text', 'Shop\n  Search\n  Checkout'])).code, 0);
    page = await launch({ width: 1024, height: 768, port: await freePort() }); watch(page, errors); await page.goto(`http://127.0.0.1:${port}/`); await until(async () => (await nodeTexts(page)).includes('Checkout'));
    const card = () => page.eval('(() => { const a = document.querySelector("#ask"), r = a.getBoundingClientRect(); return { shut: a.classList.contains("shut"), news: a.classList.contains("news"), h: Math.round(r.height), text: document.querySelector("#askq").textContent }; })()');
    const long = 'Sign-in and sync are connected and I am working on the voice step now. After that I will run the whole cooking mode once, and then come back with the two places where I am not sure what you would like it to do.';
    await dp(['--say', long]); await until(async () => (await card()).text === long); const open = await card(); assert.equal(open.shut, false); assert.ok(open.h < 130, 'a long report takes little room: ' + open.h);
    const [c, x] = [await page.rect('#ask'), await page.rect('#askX')]; assert.ok(x.x - c.x < 20 && x.y - c.y < 20, 'the close button is at the top left');
    await page.click('#askMore'); assert.ok((await card()).h > open.h, 'the whole text on request'); await page.click('#askX');
    let s = await card(); assert.equal(s.shut, true); assert.ok(s.h < 50, 'only a small button is left: ' + s.h);
    await dp(['--update', '-'], JSON.stringify({ say: 'Voice is done', tidy: true, state: { Search: 'done' } })); await until(async () => (await card()).text === 'Voice is done'); s = await card(); assert.equal(s.shut, true, 'a report does not open it again'); assert.equal(s.news, true, 'it shows that there is news');
    await page.goto(`http://127.0.0.1:${port}/`); await until(async () => (await nodeTexts(page)).includes('Checkout')); assert.equal((await card()).shut, true, 'still closed after a reload');
    await page.click('#askOpen'); s = await card(); assert.equal(s.shut, false); assert.equal(s.news, false); await page.click('#askX');
    asking = start([BRIDGE, '--port', String(port), '--no-open', '--lang', 'en', '--ask', 'Which way should it go?'], { cwd: sb.proj, env: sb.env });
    assert.ok(await until(async () => { const k = await card(); return k.text === 'Which way should it go?' && !k.shut; }, 9000), 'a question the agent waits on opens it');
    assert.deepEqual(errors, []);
  } finally { asking?.kill(); try { await page?.close(); } catch {} await stopBoard(sb); rmrf(sb.root); }
});

test('zoom: plain keys, the wheel and a menu that shows every shortcut', opts, async () => {
  const b = await board('zoom'), p = b.page, z = async () => (await p.eval('window.drawprompt.cam')).z, near = (a, c) => Math.abs(a - c) < .01;
  try {
    await p.eval('window.drawprompt.applyPush({ add: { mindmap: "Plan\\n  One\\n  Two" } })'); await p.eval('window.drawprompt.fitView()');
    await p.key('0', { code: 'Digit0' }); assert.ok(near(await z(), 1), '0 is life size'); await p.key('+', { code: 'Equal', vk: 187, mods: 8 }); assert.ok(await z() > 1.1); await p.key('-', { code: 'Minus', vk: 189 }); assert.ok(near(await z(), 1), '- undoes +');
    // one click of a mouse wheel zooms at the pointer; Ctrl does so too; the setting turns the wheel back into moving
    const wheel = (dy, o = {}) => p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 500, y: 400, deltaX: 0, deltaY: dy, pointerType: 'mouse', ...o }).then(() => sleep(400)), settled = async ok => { await until(async () => ok(await z()), 4000); return z(); }, under = () => p.eval('(() => { const c = window.drawprompt.cam; return [(500 - c.x) / c.z, (400 - c.y) / c.z]; })()');
    // two fingers on a touchpad, and a pinch (it reaches the page as a wheel with Ctrl): made in the page. Sent from outside with Ctrl, this test once hung on GitHub's macOS machine; that it was this very call is a guess, not proven
    const fingers = pinch => p.eval(`document.elementFromPoint(500, 400).dispatchEvent(new WheelEvent('wheel', { deltaY: -33, wheelDeltaY: 99, ctrlKey: ${pinch}, clientX: 500, clientY: 400, bubbles: true, cancelable: true })); 1`);
    const spot = await under(); await wheel(-120); const up = await settled(v => v > 1.1); assert.ok(up > 1.1, 'the wheel zooms in'); const now = await under(); assert.ok(Math.hypot(now[0] - spot[0], now[1] - spot[1]) < 1, 'at the pointer'); await wheel(120); assert.ok(near(await settled(v => near(v, 1)), 1));
    await fingers(false); await sleep(350); assert.ok(near(await z(), 1), 'two fingers on a touchpad move the canvas'); await fingers(true); assert.ok(await settled(v => v > 1.05) > 1.05, 'pinching zooms');
    await p.click('#zoomv'); const keys = await p.eval('[...document.querySelectorAll("#zoomm.show kbd")].map(k => k.textContent)'); for (const k of ['+', '−', '0', 'Shift 1']) assert.ok(keys.includes(k), k + ' in ' + keys);
    await p.click('#zoomm [data-z="one"]'); assert.ok(near(await settled(v => near(v, 1)), 1)); await p.click('#zoomm [data-w="pan"]'); await p.key('Escape'); const c0 = await p.eval('window.drawprompt.cam'); await wheel(-120); const c1 = await p.eval('window.drawprompt.cam'); assert.ok(near(c1.z, 1) && Math.abs(c1.y - c0.y) > 50, 'now the wheel moves the canvas');
    // typing + - 0 in a text field stays text
    await p.click('#notes'); await p.type('10-2+3'); assert.ok(near(await z(), 1)); assert.equal(await p.eval('document.querySelector("#notes").value'), '10-2+3');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
