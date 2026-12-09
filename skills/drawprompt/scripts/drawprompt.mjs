#!/usr/bin/env node
// DrawPrompt bridge: opens the sketch board in the user's browser, keeps drafts on disk,
// and hands the finished sketch (PNG + agent-readable text) back on stdout.
// Zero dependencies. Node 18+.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, '..', 'app', 'index.html');
const HOME = process.env.DRAWPROMPT_HOME || path.join(os.homedir(), '.drawprompt');
const DRAFTS = path.join(HOME, 'drafts');
const TRASH = path.join(DRAFTS, '.trash');
const STATE = path.join(HOME, 'state.json');
const MAX_BODY = 80 * 1024 * 1024;

const HELP = `DrawPrompt: let the user sketch / mind-map / type what they mean, then read it.

Usage: node drawprompt.mjs [options]

  --ask "<question>"     Shown at the top of the board: what you want the user to draw
  --seed <file|->        Pre-draw for the user. Markdown outline, or JSON:
                           {"mindmap":"Root\\n  A\\n  B","layout":"right|down",
                            "flow":[["A","B","calls"]],"links":[["A","B","depends on"]],
                            "notes":"..."}
  --seed-text "<text>"   Same as --seed, inline
  --map [dir]            Show the user a project map to correct. With --seed: your own map
                         (best). Without: a folder-tree skeleton of dir (default: cwd)
  --depth <n>            Folder depth for the --map skeleton (default 2)
  --resume [id|last]     Reopen a saved draft so the user can revise and resend
  --serve                Stay open; every "Save to project" writes a new result (no exit)
  --latest               Print the most recent result for this project and exit (no board)
  --list                 List saved drafts and exit
  --out <dir>            Where results go (default: <cwd>/.drawprompt)
  --port <n>             Preferred port (default 4747; next free one is used if busy)
  --timeout <minutes>    Give up waiting (default 30; drafts are still saved). 0 = wait forever
  --agent "<name>"       Shown on the board ("Connected to <name>")
  --lang <zh|en>         Board language for first-time users
  --no-open              Do not open a browser (prints the URL)

Result (stdout) starts with DRAWPROMPT_RESULT and lists image / brief / scene paths and
the draft id, followed by the brief itself. When you pre-drew (--seed / --map) or the
draft was handed over before, the brief starts with what the user changed. Exit codes: 0 delivered, 2 timed out, 1 error.`;

function parseArgs(argv) {
  const o = { port: 4747, timeout: 30, out: path.join(process.cwd(), '.drawprompt'), open: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    switch (a) {
      case '--ask': o.ask = next(); break;
      case '--seed': o.seedFile = next(); break;
      case '--seed-text': o.seed = next(); break;
      case '--map': o.map = argv[i + 1] && !argv[i + 1].startsWith('--') ? path.resolve(next()) : process.cwd(); break;
      case '--depth': o.depth = +next() || 2; break;
      case '--resume': o.resume = argv[i + 1] && !argv[i + 1].startsWith('--') ? next() : 'last'; break;
      case '--serve': o.serve = true; break;
      case '--latest': o.latest = true; break;
      case '--list': o.list = true; break;
      case '--out': o.out = path.resolve(next()); break;
      case '--port': o.port = +next() || 4747; break;
      case '--timeout': o.timeout = +next(); break;
      case '--agent': o.agent = next(); break;
      case '--lang': o.lang = next(); break;
      case '--layout': o.layout = next(); break;
      case '--no-open': o.open = false; break;
      case '-h': case '--help': o.help = true; break;
      default: console.error(`Unknown option: ${a}\n`); o.help = true; o.bad = true;
    }
  }
  return o;
}

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeAtomic = (f, data) => { const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, data); fs.renameSync(tmp, f); };
const okId = id => /^[a-z0-9]{4,40}$/i.test(id || '');
const draftPath = id => path.join(DRAFTS, id + '.json');

function listDrafts() {
  if (!fs.existsSync(DRAFTS)) return [];
  const out = [];
  for (const f of fs.readdirSync(DRAFTS)) {
    if (!f.endsWith('.meta.json')) continue;
    const m = readJson(path.join(DRAFTS, f), null);
    if (m && okId(m.id) && fs.existsSync(draftPath(m.id))) out.push(m);
  }
  return out.sort((a, b) => b.updated - a.updated);
}
function saveDraft(id, d) {
  fs.mkdirSync(DRAFTS, { recursive: true });
  writeAtomic(draftPath(id), JSON.stringify(d));
  writeAtomic(path.join(DRAFTS, id + '.meta.json'), JSON.stringify({ id, title: String(d.title || '').slice(0, 80), updated: d.updated || Date.now(), sentAt: d.sentAt || 0, n: Array.isArray(d.els) ? d.els.length : 0 }));
}
function trashDraft(id) {   // never hard-delete the user's work
  fs.mkdirSync(TRASH, { recursive: true });
  for (const f of [id + '.json', id + '.meta.json']) { const p = path.join(DRAFTS, f); if (fs.existsSync(p)) fs.renameSync(p, path.join(TRASH, Date.now() + '-' + f)); }
}

// Folder-tree skeleton for --map. Only a starting point: an agent that knows the project should pass its own --seed.
const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'target', 'vendor', 'venv', 'coverage', '__pycache__', 'bin', 'obj']);
function folderMap(root, depth = 2, cap = 12) {
  const lines = [path.basename(root) || root];
  const walk = (dir, d) => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    ents = ents.filter(e => !e.name.startsWith('.') && !SKIP.has(e.name)).sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name));
    for (const e of ents.slice(0, cap)) { lines.push('  '.repeat(d) + e.name + (e.isDirectory() ? '/' : '')); if (e.isDirectory() && d < depth) walk(path.join(dir, e.name), d + 1); }
    if (ents.length > cap) lines.push('  '.repeat(d) + `… +${ents.length - cap}`);
  };
  walk(root, 1);
  return JSON.stringify({ mindmap: lines.join('\n'), layout: 'right' });
}

function printResult(dir) {
  const brief = path.join(dir, 'sketch.md'), image = path.join(dir, 'sketch.png'), scene = path.join(dir, 'scene.json');
  const lines = ['DRAWPROMPT_RESULT'];
  if (fs.existsSync(image)) lines.push('image: ' + image);
  lines.push('brief: ' + brief, 'scene: ' + scene);
  const id = readJson(scene, {}).id;
  if (okId(id)) lines.push('draft: ' + id + '   (same picture again, with your reply as --ask: --resume ' + id + ')');
  lines.push('', '----- brief (same as sketch.md) -----', fs.existsSync(brief) ? fs.readFileSync(brief, 'utf8') : '(missing)');
  if (fs.existsSync(image)) lines.push('', '----- next step -----', 'Open the image above with your file/image reading tool before acting: layout, freehand marks and annotations are only in the picture.');
  console.log(lines.join('\n'));
}
function writeResult(outRoot, body) {
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const slug = String(body.title || '').replace(/[\\/:*?"<>|\s.]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  const dir = path.join(outRoot, slug ? `${stamp}-${slug}` : stamp), latest = path.join(outRoot, 'latest');
  fs.mkdirSync(dir, { recursive: true });
  const gi = path.join(outRoot, '.gitignore');
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, '# Sketches may be private. Delete this file if you want to commit them.\n*\n');
  const files = { 'sketch.md': String(body.markdown || ''), 'scene.json': JSON.stringify(body.scene || {}) };
  if (typeof body.png === 'string' && body.png.startsWith('data:image/png;base64,')) files['sketch.png'] = Buffer.from(body.png.slice(22), 'base64');
  fs.rmSync(latest, { recursive: true, force: true }); fs.mkdirSync(latest, { recursive: true });
  for (const [name, data] of Object.entries(files)) { fs.writeFileSync(path.join(dir, name), data); fs.writeFileSync(path.join(latest, name), data); }
  fs.writeFileSync(path.join(latest, 'FROM.txt'), dir + '\n');
  return dir;
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { const c = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }); c.on('error', () => {}); c.unref(); } catch {}
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(HELP); process.exit(o.bad ? 1 : 0); }
  if (o.list) { for (const d of listDrafts()) console.log(`${d.id}\t${new Date(d.updated).toISOString().slice(0, 16)}\t${d.sentAt ? 'sent' : 'draft'}\t${d.title || '(untitled)'}`); return; }
  if (o.latest) {
    const dir = path.join(o.out, 'latest');
    if (!fs.existsSync(path.join(dir, 'sketch.md'))) { console.error(`No sketch saved for this project yet (${dir}).`); process.exit(1); }
    printResult(dir); return;
  }
  if (o.seedFile) o.seed = o.seedFile === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(o.seedFile), 'utf8');
  if (o.map && !o.seed) { if (!fs.existsSync(o.map)) { console.error('No such folder: ' + o.map); process.exit(1); } o.seed = folderMap(o.map, o.depth || 2); }
  if (!fs.existsSync(APP)) { console.error('Board file missing: ' + APP); process.exit(1); }
  fs.mkdirSync(DRAFTS, { recursive: true });

  let port = o.port, done = false;
  const session = () => ({ mode: o.serve ? 'serve' : 'agent', agent: o.agent || '', prompt: o.ask || '', seed: o.seed || '', map: !!o.map, layout: o.layout || '', resume: o.resume || '', lang: o.lang || '', current: readJson(STATE, {}).current || '' });
  const send = (res, code, obj) => { const b = Buffer.from(JSON.stringify(obj)); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, 'cache-control': 'no-store' }); res.end(b); };
  const readBody = req => new Promise((ok, bad) => { const chunks = []; let n = 0; req.on('data', c => { n += c.length; if (n > MAX_BODY) { bad(new Error('too large')); req.destroy(); } else chunks.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { bad(e); } }); req.on('error', bad); });

  const server = http.createServer(async (req, res) => {
    try {
      // local only: refuse anything that is not addressed to this loopback origin (blocks DNS rebinding / cross-site posts)
      const host = String(req.headers.host || ''), good = [`127.0.0.1:${port}`, `localhost:${port}`];
      if (!good.includes(host)) return send(res, 403, { ok: false, error: 'forbidden host' });
      const origin = req.headers.origin;
      if (origin && !good.some(h => origin === 'http://' + h)) return send(res, 403, { ok: false, error: 'forbidden origin' });
      const url = new URL(req.url, 'http://' + host), p = url.pathname, m = req.method;

      if (m === 'GET' && (p === '/' || p === '/index.html')) { const b = fs.readFileSync(APP); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); return res.end(b); }
      if (m === 'GET' && p === '/api/session') return send(res, 200, session());
      if (m === 'GET' && p === '/api/drafts') return send(res, 200, listDrafts());
      if (m === 'POST' && p === '/api/state') { const b = await readBody(req); if (okId(b.current)) writeAtomic(STATE, JSON.stringify({ current: b.current })); return send(res, 200, { ok: true }); }
      const dm = p.match(/^\/api\/drafts\/([a-z0-9]+)$/i);
      if (dm && okId(dm[1])) {
        const id = dm[1];
        if (m === 'GET') { if (!fs.existsSync(draftPath(id))) return send(res, 404, { ok: false }); const b = fs.readFileSync(draftPath(id)); res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); return res.end(b); }
        if (m === 'PUT' || m === 'POST') { const d = await readBody(req); d.id = id; saveDraft(id, d); writeAtomic(STATE, JSON.stringify({ current: id })); return send(res, 200, { ok: true }); }
        if (m === 'DELETE') { trashDraft(id); return send(res, 200, { ok: true }); }
      }
      if (m === 'POST' && p === '/api/submit') {
        const body = await readBody(req);
        const dir = writeResult(o.out, body);
        send(res, 200, { ok: true, dir });
        if (o.serve) { console.log(`\n[drawprompt] saved ${dir}`); return; }
        if (!done) { done = true; printResult(dir); setTimeout(() => process.exit(0), 400); }
        return;
      }
      send(res, 404, { ok: false, error: 'not found' });
    } catch (e) { try { send(res, 500, { ok: false, error: String(e && e.message || e) }); } catch {} }
  });

  await new Promise((ok, bad) => {
    let tries = 0;
    server.on('error', e => { if (e.code === 'EADDRINUSE' && tries++ < 30) { port++; server.listen(port, '127.0.0.1'); } else bad(e); });
    server.on('listening', ok);
    server.listen(port, '127.0.0.1');
  });
  const url = `http://127.0.0.1:${port}/`;
  console.error(`[drawprompt] board: ${url}`);
  console.error(o.serve ? '[drawprompt] serving; press Ctrl+C to stop. Results go to ' + o.out : '[drawprompt] waiting for the user to hand the sketch over…');
  if (o.open) openBrowser(url);
  if (!o.serve && o.timeout > 0) setTimeout(() => {
    if (done) return;
    console.log(`DRAWPROMPT_TIMEOUT\nThe user has not handed the sketch over after ${o.timeout} min. Nothing is lost: drafts are auto-saved in ${DRAFTS}.\nAsk the user whether they are still drawing; rerun with --resume to reopen the same draft.`);
    process.exit(2);
  }, o.timeout * 60000).unref?.();
}
main().catch(e => { console.error('[drawprompt] ' + (e && e.stack || e)); process.exit(1); });
