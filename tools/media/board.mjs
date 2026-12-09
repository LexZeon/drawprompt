// Starts a throwaway DrawPrompt board (own DRAWPROMPT_HOME, own project folder) and opens it in a
// headless browser, with helpers to find things on the canvas. Capture-only: the app is not changed.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, '../../skills/drawprompt/scripts/drawprompt.mjs');
let nth = 0;

export async function openBoard({ args = [], seed, width = 1280, height = 720, scale = 1, lang = 'en', port = 4830, cdpPort = 9377, mobile = false, projRoot, file } = {}) {
  const root = join(tmpdir(), `drawprompt-media-${process.pid}-${++nth}`);
  rmSync(root, { recursive: true, force: true });
  const home = join(root, 'home'), proj = join(projRoot || root, 'recipe-app'); if (projRoot) rmSync(proj, { recursive: true, force: true }); mkdirSync(home, { recursive: true }); mkdirSync(proj, { recursive: true });
  // file: open index.html straight from disk, the way a double-click does (no script, no server)
  let out = '', err = '', srv = null, url = file;
  if (!file) {
  const a = [SCRIPT, '--once', '--agent', 'Claude', '--lang', lang, '--no-open', '--port', String(port), '--timeout', '900', ...args];
  if (seed) { const f = join(root, 'seed.json'); writeFileSync(f, typeof seed === 'string' ? seed : JSON.stringify(seed)); a.push('--seed', f); }
  srv = spawn(process.execPath, a, { cwd: proj, env: { ...process.env, DRAWPROMPT_HOME: home } });
  srv.stdout.on('data', (d) => (out += d)); srv.stderr.on('data', (d) => (err += d));
  for (let i = 0; i < 60 && !url; i++) { await sleep(100); const m = (out + err).match(/http:\/\/[^\s]+/); if (m) url = m[0]; }
  if (!url) throw new Error('board did not start: ' + out + err);
  }
  const page = await launch({ width, height, scale, port: cdpPort, lang: { zh: 'zh-CN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', es: 'es-ES' }[lang] || 'en-US' });
  if (mobile) await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: true });
  await page.goto(url.replace('127.0.0.1', 'localhost'));
  if (file) await page.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  await sleep(1200);
  // Borrow references to the app's private camera and helpers through the debugger, so the capture
  // script can turn "the node called X" into screen coordinates for real mouse events.
  await page.send('Debugger.enable');
  const paused = new Promise((res) => page.on((m) => { if (m.method === 'Debugger.paused') res(m.params); }));
  await page.send('Debugger.pause');
  page.rawMove(page.width / 2 + 3, page.height / 2 + 3);
  const p = await paused;
  const fr = p.callFrames.find((f) => f.url.includes('localhost') || f.url.startsWith('file:')) || p.callFrames[0];
  const r = await page.send('Debugger.evaluateOnCallFrame', { callFrameId: fr.callFrameId, expression: 'window.__dp = { cam, bounds, byId, findByText, get sel(){ return sel; } }; 1' });
  await page.send('Debugger.resume'); await page.send('Debugger.disable');
  if (r.exceptionDetails || !(await page.eval('!!window.__dp'))) throw new Error('could not reach the board internals');
  // a visible pointer: headless screenshots have none
  await page.eval(`(()=>{const c=document.createElement('div');c.id='__cur';c.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px)';
    c.innerHTML='<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.5 14 L10.5 20.5 L13 19.3 L10 13 L16 13 Z" fill="#1d1c1a" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);const mv=e=>{c.style.transform='translate('+(e.clientX-3)+'px,'+(e.clientY-2)+'px)'};addEventListener('pointermove',mv,true);addEventListener('mousemove',mv,true);})()`);

  const board = {
    page, url, root, proj, home, srv,
    get stdout() { return out; }, get stderr() { return err; },
    cursor(on) { return page.eval(`document.getElementById('__cur').style.display=${on ? "''" : "'none'"}`); },
    // screen box of the element whose text is `text` (as the app's own findByText sees it)
    async box(text) {
      const b = await page.eval(`(()=>{const d=window.__dp,e=d.findByText(${JSON.stringify(text)});if(!e)return null;const b=d.bounds(e),c=d.cam;return{x:b.x*c.z+c.x,y:b.y*c.z+c.y,w:b.w*c.z,h:b.h*c.z,id:e.id,type:e.type}})()`);
      if (!b) throw new Error('nothing on the board says ' + text);
      b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2; return b;
    },
    cam() { return page.eval('({...window.__dp.cam})'); },
    els() { return page.eval(`window.drawprompt.state.els.map(e=>{const b=window.__dp.bounds(e),c=window.__dp.cam;return{id:e.id,type:e.type,text:e.text||'',x:Math.round(b.x*c.z+c.x),y:Math.round(b.y*c.z+c.y),w:Math.round(b.w*c.z),h:Math.round(b.h*c.z)}})`); },
    async close() { await page.close(); try { srv && srv.kill(); } catch {} await sleep(200); try { rmSync(root, { recursive: true, force: true }); if (projRoot) rmSync(projRoot, { recursive: true, force: true }); } catch {} },
  };
  return board;
}
