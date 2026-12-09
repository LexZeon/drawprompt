// The README pictures for the live project map: a map whose nodes open deeper maps.
//   node tools/media/maps.mjs [docs/media] [en|zh]
// Starts a throwaway shared board (own DRAWPROMPT_HOME, own project folder), lets "the agent" draw
// three maps through the normal CLI, then clicks through them with real mouse events.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { makeGif, smallPng } from './gif.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, '../../skills/drawprompt/scripts/drawprompt.mjs');
const OUT = resolve(process.argv[2] || 'docs/media'), LANG = process.argv[3] === 'zh' ? 'zh' : 'en';
const W = 1600, H = 900, SCALE = 1.08, PORT = 4836;

const T = {
  en: {
    ask: 'This is how I see the project. Blue ↳ = a deeper map',
    home: 'Recipe app\n  [done] Frontend @src/ui\n    Home page\n    [doing] Recipe page\n  [doing] Backend >> Backend\n    Recipe API\n    Auth service\n  [todo] Data\n    Recipes table',
    backendPath: 'Backend', backend: 'Backend\n  [done] Recipe API @src/api\n    List\n    Search by ingredient\n  [doing] Auth service\n  [todo] Jobs\n    Photo import',
    authPath: 'Backend/Auth', authFrom: 'Auth service', auth: 'Auth\n  [done] Sign up\n  [doing] Login @src/api/login.ts\n    Password\n    Magic link\n  [todo] Tokens\n  [todo] Password reset',
    say: 'Working on Login now',
  },
  zh: {
    ask: '这是我理解的项目。蓝色 ↳ = 里面还有一张更细的地图',
    home: '菜谱应用\n  [done] 前端 @src/ui\n    首页\n    [doing] 菜谱页\n  [doing] 后端 >> 后端\n    菜谱接口\n    登录服务\n  [todo] 数据\n    菜谱表',
    backendPath: '后端', backend: '后端\n  [done] 菜谱接口 @src/api\n    列表\n    按食材搜索\n  [doing] 登录服务\n  [todo] 后台任务\n    拍照导入',
    authPath: '后端/登录', authFrom: '登录服务', auth: '登录\n  [done] 注册\n  [doing] 登录 @src/api/login.ts\n    密码\n    邮件链接\n  [todo] 令牌\n  [todo] 找回密码',
    say: '正在做登录',
  },
}[LANG];

const root = join(tmpdir(), 'drawprompt-maps-' + process.pid), home = join(root, 'home'), proj = join(root, 'recipe-app'), shots = join(root, 'shots');
rmSync(root, { recursive: true, force: true }); for (const d of [home, proj, shots]) mkdirSync(d, { recursive: true });
const dp = (...a) => execFileSync(process.execPath, [SCRIPT, ...a.map(String)], { cwd: proj, env: { ...process.env, DRAWPROMPT_HOME: home }, encoding: 'utf8' });
const file = (name, text) => { writeFileSync(join(proj, name), text); return name; };

let page;
try {
  // the agent's side, exactly as SKILL.md describes it
  dp('--live', '--no-open', '--port', PORT, '--lang', LANG, '--agent', 'Claude', '--map', '--seed', file('map.json', JSON.stringify({ mindmap: T.home, layout: 'right' })), '--ask', T.ask);
  dp('--submap', T.backendPath, '--seed', file('backend.md', T.backend));
  dp('--submap', T.authPath, '--seed', file('auth.md', T.auth), '--from', T.authFrom);

  page = await launch({ width: W, height: H, scale: SCALE, port: 9378, lang: LANG === 'zh' ? 'zh-CN' : 'en-US' });
  await page.goto(`http://localhost:${PORT}/`); await sleep(1800);
  // borrow the app's private camera and helpers through the debugger (capture-only: the app is not changed)
  await page.send('Debugger.enable');
  const paused = new Promise((res) => page.on((m) => { if (m.method === 'Debugger.paused') res(m.params); }));
  await page.send('Debugger.pause'); page.rawMove(W / 2 + 3, H / 2 + 3);
  const fr = (await paused).callFrames[0];
  await page.send('Debugger.evaluateOnCallFrame', { callFrameId: fr.callFrameId, expression: 'window.__dp = { cam, linkSpot, get els(){ return S.els; } }; 1' });
  await page.send('Debugger.resume'); await page.send('Debugger.disable');
  if (!(await page.eval('!!window.__dp'))) throw new Error('could not reach the board internals');
  await page.eval(`(()=>{const c=document.createElement('div');c.id='__cur';c.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px)';
    c.innerHTML='<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.5 14 L10.5 20.5 L13 19.3 L10 13 L16 13 Z" fill="#1d1c1a" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);const mv=e=>{c.style.transform='translate('+(e.clientX-3)+'px,'+(e.clientY-2)+'px)'};addEventListener('pointermove',mv,true);addEventListener('mousemove',mv,true);})()`);
  await page.eval(`document.querySelector('#toast') && document.querySelector('#toast').classList.remove('show')`);

  const frames = []; let n = 0;
  const shot = async (sec) => { const f = join(shots, String(n++).padStart(3, '0') + '.png'); await page.shot(f); frames.push({ file: f, cs: sec * 100 }); return f; };
  const glide = async (x, y) => { const a = { ...page.mouse }; for (let i = 1; i <= 6; i++) { const k = i / 6, e = k * k * (3 - 2 * k); await page.rawMove(a.x + (x - a.x) * e, a.y + (y - a.y) * e); await sleep(30); await shot(0.06); } };
  const click = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }); await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }); };
  const badge = (sub) => page.eval(`(()=>{const d=window.__dp,e=d.els.find(x=>x.sub===${JSON.stringify(sub)});if(!e)return null;const g=d.linkSpot(e),c=d.cam;return{x:g.x*c.z+c.x,y:g.y*c.z+c.y}})()`);
  const rect = (sel) => page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const hideToast = () => page.eval(`(()=>{const t=document.querySelector('#toast');if(t)t.classList.remove('show')})()`);
  const enter = async (sub) => { const p = await badge(sub); if (!p) throw new Error('no ↳ for ' + sub); await glide(p.x, p.y); await shot(0.5); await click(p.x, p.y); await sleep(1100); await hideToast(); await sleep(250); };

  await page.rawMove(W * 0.55, H * 0.8); await sleep(5200); await hideToast(); await sleep(300);   // let the 'new sub-map' spotlight fade
  await shot(1.8);                                               // the home map
  await enter(T.backendPath); await shot(1.6);                    // into Backend
  await enter(T.authPath);                                        // into Backend/Auth
  dp('--update', file('u.json', JSON.stringify({ map: T.authPath, say: T.say })));   // the agent says one line while the user watches
  await sleep(900); await hideToast(); await sleep(250);
  const deepShot = await shot(2.2);
  const up = await rect('#crumbs .up'); await glide(up.x, up.y); await shot(0.5); await click(up.x, up.y); await sleep(1100); await hideToast(); await sleep(250); await shot(1.2);   // back to the parent
  const pill = await rect('#bDrafts'); await glide(pill.x, pill.y); await click(pill.x, pill.y); await sleep(900);
  const treeShot = await shot(2.6);                               // the tree of all maps

  const sfx = LANG === 'en' ? '' : '.' + LANG, out = (name, buf) => { const f = join(OUT, name); writeFileSync(f, buf); console.log(`${name}  ${(statSync(f).size / 1024).toFixed(0)} KB`); };
  mkdirSync(OUT, { recursive: true });
  out(`maps${sfx}.gif`, makeGif(frames));
  out(`maps-deep${sfx}.png`, smallPng(deepShot)); out(`maps-tree${sfx}.png`, smallPng(treeShot));
} finally {
  try { dp('--stop'); } catch {}
  try { if (page) { await page.close(); } } catch {}
  await sleep(300); try { rmSync(root, { recursive: true, force: true }); } catch {}
}
