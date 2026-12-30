// Minimal Chrome DevTools Protocol driver for a headless Edge/Chrome. No dependencies (Node 22+).
// Used to make the README pictures and the promo video, and by the browser tests; the skill itself does not need it.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.BROWSER_BIN,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

export const findBrowser = () => CANDIDATES.find((p) => existsSync(p)) || null;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ width = 1280, height = 720, scale = 1, port = 9377, url = 'about:blank', lang = 'en-US', args = [] } = {}) {
  const bin = findBrowser();
  if (!bin) throw new Error('No Edge/Chrome found. Set BROWSER_BIN.');
  const profile = join(tmpdir(), 'drawprompt-media-profile-' + port);
  rmSync(profile, { recursive: true, force: true });   // a fresh profile: the board keeps a second copy of drafts in browser storage
  mkdirSync(profile, { recursive: true });
  // Linux CI machines (Ubuntu 24.04) block the namespaces Chrome's sandbox needs: there it runs without one, as every CI recipe does
  const noSandbox = process.platform === 'linux' && (process.env.CI || process.getuid?.() === 0) ? ['--no-sandbox'] : [];
  const proc = spawn(bin, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', `--lang=${lang}`, `--accept-lang=${lang}`, ...noSandbox, ...args, 'about:blank',
  ], { stdio: 'ignore' });
  proc.profile = profile;
  let targets;
  for (let i = 0; i < 80; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
    await sleep(150);
  }
  const target = targets && targets.find((t) => t.type === 'page');
  if (!target) { proc.kill(); throw new Error('Browser did not start'); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else for (const l of listeners) l(m);
  };
  // a call the browser never answers fails after a while and says which one it was, instead of waiting for ever
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq, t = setTimeout(() => { pending.delete(id); rej(new Error(`the browser did not answer ${method} ${JSON.stringify(params).slice(0, 200)}`)); }, 90000); t.unref();
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } }); ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });

  const page = {
    send, proc, width, height, scale, mouse: { x: width / 2, y: height / 2 }, onFrame: null,
    on(fn) { listeners.push(fn); },
    async goto(u) { await send('Page.navigate', { url: u }); await sleep(900); },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n' + expr.slice(0, 200));
      return r.result.value;
    },
    async shot(file, clip) {
      const p = { format: 'png', optimizeForSpeed: !file }; if (clip) p.clip = { ...clip, scale: 1 };
      const r = await send('Page.captureScreenshot', p); const buf = Buffer.from(r.data, 'base64');
      if (file) writeFileSync(file, buf); return buf;
    },
    async frame(n = 1) { if (page.onFrame) for (let i = 0; i < n; i++) await page.onFrame(); },
    async hold(ms) { if (page.onFrame) await page.frame(Math.max(1, Math.round(ms / (1000 / (page.fps || 30))))); else await sleep(ms); },
    async rect(sel) {
      return page.eval(`(()=>{const e=typeof(${JSON.stringify(sel)})==='string'?document.querySelector(${JSON.stringify(sel)}):null;if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2}})()`);
    },
    // centre of the first element matching `sel` whose text is exactly `text`
    async rectText(sel, text) {
      return page.eval(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(n=>n.textContent.trim()===${JSON.stringify(text)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2}})()`);
    },
    async rawMove(x, y, buttons = 0) { page.mouse = { x, y }; await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons, button: buttons ? 'left' : 'none', pointerType: 'mouse' }); },
    // eased move; one captured frame per step when recording
    async move(x, y, { steps, buttons = 0 } = {}) {
      const a = { ...page.mouse }; const d = Math.hypot(x - a.x, y - a.y);
      const n = steps || Math.max(4, Math.min(26, Math.round(d / 28)));
      for (let i = 1; i <= n; i++) { const t = i / n; const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; await page.rawMove(a.x + (x - a.x) * e, a.y + (y - a.y) * e, buttons); await page.frame(); }
    },
    async down() { const { x, y } = page.mouse; await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }); },
    async up() { const { x, y } = page.mouse; await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }); },
    async click(x, y, { count = 1 } = {}) {
      if (typeof x === 'string') { const r = await page.rect(x); if (!r) throw new Error('no element ' + x); y = r.cy; x = r.cx; }
      await page.move(x, y); await page.frame(3);
      for (let c = 1; c <= count; c++) {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: c, pointerType: 'mouse' });
        await page.frame(2);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: c, pointerType: 'mouse' });
      }
      await page.frame(6);
    },
    // drag along a list of points with the button held (freehand strokes, connectors, moving things)
    async drag(points, { stepLen = 9 } = {}) {
      await page.move(points[0][0], points[0][1]); await page.frame(2); await page.down(); await page.frame(1);
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = [page.mouse.x, page.mouse.y]; const [x1, y1] = points[i];
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / stepLen));
        for (let k = 1; k <= n; k++) { await page.rawMove(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, 1); await page.frame(); }
      }
      await page.up(); await page.frame(4);
    },
    async wheel(x, y, dy, { steps = 6 } = {}) {
      await page.move(x, y);
      for (let i = 0; i < steps; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy / steps, pointerType: 'mouse' }); await page.frame(2); }
    },
    async key(key, { code, vk, mods = 0, text } = {}) {
      const VK = { Tab: 9, Enter: 13, Escape: 27, Backspace: 8, Delete: 46, F2: 113, ' ': 32 };
      const v = vk || VK[key] || (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
      const c = code || (key.length === 1 ? (/[a-z]/i.test(key) ? 'Key' + key.toUpperCase() : /\d/.test(key) ? 'Digit' + key : '') : key);
      const t = text !== undefined ? text : (key === 'Enter' ? '\r' : key.length === 1 && !(mods & 2) ? key : undefined);
      await send('Input.dispatchKeyEvent', { type: t ? 'keyDown' : 'rawKeyDown', key, code: c, windowsVirtualKeyCode: v, nativeVirtualKeyCode: v, modifiers: mods, text: t, unmodifiedText: t });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: c, windowsVirtualKeyCode: v, nativeVirtualKeyCode: v, modifiers: mods });
      await page.frame(3);
    },
    async type(text, { per = 2 } = {}) {
      for (const ch of text) { await send('Input.insertText', { text: ch }); await page.frame(per); }
    },
    async close() {
      try { await Promise.race([send('Browser.close'), sleep(2000)]); } catch {} try { ws.close(); } catch {}
      for (let i = 0; i < 20 && proc.exitCode === null; i++) await sleep(100);
      // a busy computer closes it slowly: take the whole family, or its helper processes stay behind
      if (proc.exitCode === null) { if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); try { proc.kill(); } catch {} }
      proc.unref(); await sleep(200);
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    },
  };
  if (url !== 'about:blank') await page.goto(url);
  return page;
}
