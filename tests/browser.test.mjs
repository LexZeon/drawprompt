// The board in a real (headless) Chrome or Edge, driven with real mouse and keyboard events.
// Needs Node 22+ (built-in WebSocket) and Chrome or Edge; skipped otherwise, except on CI, where a skip would hide a failure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BRIDGE, NODE_MAJOR, freePort, rmrf, run, sandbox, sleep, start, stopBoard } from './helpers.mjs';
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

test('screen readers and keyboard: every control has a name in every language; Tab, Enter and the mouse all work', { skip }, async () => {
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

test('dark mode: follows the system, the button cycles it, and the agent still gets a light picture', { skip }, async () => {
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

test('shared board: the agent updates a map the user is not looking at; it lands at once, --read shows it, a link switches maps', { skip }, async () => {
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

test('structures mix: a tree carries a mind-map branch and the other way round; the user flips a branch; the text says where', { skip }, async () => {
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

test('sub-maps: one opens from the node that already links to it, a missing one says so; the agent removes and redraws; every map has its own address', { skip }, async () => {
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
