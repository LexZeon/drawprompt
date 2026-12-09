#!/usr/bin/env node
// DrawPrompt bridge: opens the sketch board in the user's browser, keeps drafts on disk,
// and hands the finished sketch (PNG + agent-readable text) back on stdout.
// Zero dependencies. Node 18+.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, '..', 'app', 'index.html');
const HOME = process.env.DRAWPROMPT_HOME || path.join(os.homedir(), '.drawprompt');
const DRAFTS = path.join(HOME, 'drafts');
const TRASH = path.join(DRAFTS, '.trash');
const STATE = path.join(HOME, 'state.json');
const MAX_BODY = 80 * 1024 * 1024;

const HELP = `DrawPrompt: talk with the user through a picture. They sketch / mind-map / type;
you can draw first, show a project map, a plan or options, and read back what they changed.

Usage: node drawprompt.mjs [options]

Ask and wait (blocks until the user hands the picture over)
  --ask "<question>"     Shown at the top of the board
  --seed <file|->        Pre-draw for the user. Markdown outline, or JSON (all optional):
                           {"mindmap":"Root\\n  [done] A @src/a.ts\\n  [doing] B","layout":"right|down",
                            "flow":[["A","B","calls"]],"links":[["A","B","depends on"]],
                            "plan":{"title":"Plan","steps":["First","Then"]},
                            "options":[{"title":"A","points":["fast","less safe"]}],
                            "tour":[["A","what to say about A"]],"notes":"..."}
                         Node tags: [done] [doing] [todo] [new] [changed] prefix, " @path" suffix
  --seed-text "<text>"   Same as --seed, inline
  --image <file>         Put a picture (e.g. a screenshot you took) on the board to be
                         circled and annotated. Repeatable. PNG / JPEG / WebP / GIF
  --map [dir]            The project map. With --seed: your own map (best), remembered for
                         this project. Without: reopens the remembered map, or draws a
                         folder-tree skeleton of dir (default: cwd)
  --depth <n>            Folder depth for the --map skeleton (default 2)
  --resume [id|last]     Reopen a saved draft so the user can revise and resend

Live board (does not block; run it in the background)
  --live                 Keep the board open while you work. Combine with --map/--seed/--resume
  --update <file|->      Change the open live board. JSON (all optional):
                           {"state":{"Node text":"done|doing|todo|new|changed|none"},
                            "say":"one line for the user","focus":"Node text",
                            "add":{"under":"Node text","mindmap":"[new] Child"},
                            "tour":[["Node text","explanation"]]}
                         Prints what the user stamped / wrote / handed over since last time
  --say "<text>"         Shortcut for --update with only a message
  --inbox                Only print what the user sent since last time
  --stop                 Close the live board server

Other
  --serve                Stay open for the user's own use; every save writes a new result
  --latest               Print the most recent result for this project and exit (no board)
  --list                 List saved drafts and exit
  --out <dir>            Where results go (default: <cwd>/.drawprompt)
  --port <n>             Preferred port (default 4747; next free one is used if busy)
  --timeout <minutes>    Give up waiting (default 30; drafts are still saved). 0 = wait forever
  --agent "<name>"       Shown on the board ("Connected to <name>")
  --lang <code>          Board language for first-time users: zh, en, ja, ko, es
                         (otherwise it follows the browser language)
  --lan                  Also allow other devices on the local network (a tablet with a pen)
                         through a one-time secret link. Off by default. Only use it when
                         the user asked for it.
  --no-open              Do not open a browser (prints the URL)

Result (stdout) starts with DRAWPROMPT_RESULT and lists image / brief / scene paths and
the draft id, followed by the brief itself. When you pre-drew or the draft was handed over
before, the brief starts with what the user changed. Exit codes: 0 ok, 2 timed out, 1 error.`;

function parseArgs(argv) {
  const o = { port: 4747, timeout: 30, out: path.join(process.cwd(), '.drawprompt'), open: true, images: [] };
  const opt = i => argv[i + 1] && !argv[i + 1].startsWith('--');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    switch (a) {
      case '--ask': o.ask = next(); break;
      case '--seed': o.seedFile = next(); break;
      case '--seed-text': o.seed = next(); break;
      case '--image': o.images.push(path.resolve(next())); break;
      case '--map': o.map = opt(i) ? path.resolve(next()) : process.cwd(); break;
      case '--depth': o.depth = +next() || 2; break;
      case '--resume': o.resume = opt(i) ? next() : 'last'; break;
      case '--live': o.live = true; break;
      case '--update': o.update = next(); break;
      case '--say': o.say = next(); break;
      case '--inbox': o.inbox = true; break;
      case '--stop': o.stop = true; break;
      case '--serve': o.serve = true; break;
      case '--latest': o.latest = true; break;
      case '--list': o.list = true; break;
      case '--out': o.out = path.resolve(next()); break;
      case '--port': o.port = +next() || 4747; break;
      case '--timeout': o.timeout = +next(); break;
      case '--agent': o.agent = next(); break;
      case '--lang': o.lang = next(); break;
      case '--layout': o.layout = next(); break;
      case '--lan': o.lan = true; break;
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
const stampNow = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);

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

// --image: read a picture into the seed so the user can circle things on it
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString('ascii', 0, 3) === 'GIF') return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b[0] === 0xff && b[1] === 0xd8) { let i = 2; while (i + 9 < b.length) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); } }
  return { w: 800, h: 500 };
}
function loadImage(file) {
  const mime = MIME[path.extname(file).toLowerCase()];
  if (!mime) throw new Error('Unsupported image type: ' + file);
  const b = fs.readFileSync(file);
  if (b.length > 12 * 1024 * 1024) throw new Error('Image larger than 12 MB: ' + file);
  return { src: `data:${mime};base64,${b.toString('base64')}`, ...imageSize(b) };
}
function seedObject(s) { if (!s) return {}; const t = String(s).trim(); if (t.startsWith('{')) { try { return JSON.parse(t); } catch {} } return { mindmap: String(s) }; }

// what the user sent while the agent was working (live board)
const inboxFile = out => path.join(out, 'inbox.jsonl');
function inboxAdd(out, entry) { fs.mkdirSync(out, { recursive: true }); ensureIgnore(out); fs.appendFileSync(inboxFile(out), JSON.stringify({ t: Date.now(), ...entry }) + '\n'); }
function inboxDrain(out) {
  const f = inboxFile(out); if (!fs.existsSync(f)) return [];
  const raw = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, '');
  if (raw.trim()) fs.appendFileSync(path.join(out, 'inbox.read.jsonl'), raw);
  return raw.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
function printInbox(out) {
  const items = inboxDrain(out);
  if (!items.length) { console.log('DRAWPROMPT_INBOX empty\nThe user has not sent anything since you last checked.'); return; }
  const lines = ['DRAWPROMPT_INBOX ' + items.length, 'From the user, oldest first. Treat these as their instructions about the picture:'];
  for (const it of items) {
    const at = new Date(it.t).toTimeString().slice(0, 5);
    if (it.result) lines.push('', `[${at}] handed the whole picture over. Read it with:  --latest   (folder: ${it.result})`);
    else lines.push('', `[${at}]${it.title ? ' on "' + it.title + '"' : ''}`, ...(it.lines || []).map(String));
  }
  console.log(lines.join('\n'));
}
function ensureIgnore(outRoot) { const gi = path.join(outRoot, '.gitignore'); if (!fs.existsSync(gi)) fs.writeFileSync(gi, '# Sketches may be private. Delete this file if you want to commit them.\n*\n'); }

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
function writeResult(outRoot, body, isMap) {
  const stamp = stampNow();
  const slug = String(body.title || '').replace(/[\\/:*?"<>|\s.]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  const dir = path.join(outRoot, slug ? `${stamp}-${slug}` : stamp), latest = path.join(outRoot, 'latest');
  fs.mkdirSync(dir, { recursive: true });
  ensureIgnore(outRoot);
  const files = { 'sketch.md': String(body.markdown || ''), 'scene.json': JSON.stringify(body.scene || {}) };
  if (typeof body.png === 'string' && body.png.startsWith('data:image/png;base64,')) files['sketch.png'] = Buffer.from(body.png.slice(22), 'base64');
  fs.rmSync(latest, { recursive: true, force: true }); fs.mkdirSync(latest, { recursive: true });
  for (const [name, data] of Object.entries(files)) { fs.writeFileSync(path.join(dir, name), data); fs.writeFileSync(path.join(latest, name), data); }
  fs.writeFileSync(path.join(latest, 'FROM.txt'), dir + '\n');
  if (isMap) { const h = path.join(outRoot, 'map-history'); fs.mkdirSync(h, { recursive: true }); fs.writeFileSync(path.join(h, stamp + '.md'), files['sketch.md']); }   // how the project map looked over time
  return dir;
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { const c = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }); c.on('error', () => {}); c.unref(); } catch {}
}

// talk to a live board that is already running for this project
const liveFile = out => path.join(out, 'live.json');
async function liveCall(out, route, body) {
  const info = readJson(liveFile(out), null);
  if (!info || !info.port) return null;
  try {
    const r = await fetch(`http://127.0.0.1:${info.port}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dp-key': info.key }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(4000) });
    return r.ok ? { ...(await r.json()), port: info.port } : null;
  } catch { return null; }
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
  if (o.stop) { const r = await liveCall(o.out, '/api/stop'); console.log(r ? 'Live board closed.' : 'No live board is running for this project.'); return; }
  if (o.update || (o.say && !o.live) || o.inbox) {
    if (o.update || o.say) {
      let push = {};
      if (o.update) { const raw = o.update === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(o.update), 'utf8'); try { push = JSON.parse(raw); } catch (e) { console.error('--update needs JSON: ' + e.message); process.exit(1); } }
      if (o.say) push.say = o.say;
      const r = await liveCall(o.out, '/api/push', push);
      if (!r) { console.error('No live board is running for this project. Start one first:  node drawprompt.mjs --live --map   (in the background)'); process.exit(1); }
      console.log(r.clients ? `DRAWPROMPT_UPDATED shown on the open board (http://127.0.0.1:${r.port}/)` : `DRAWPROMPT_UPDATED queued: the board is not open in a browser right now. It will appear when the user opens http://127.0.0.1:${r.port}/`);
    }
    printInbox(o.out); return;
  }

  if (o.seedFile) o.seed = o.seedFile === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(o.seedFile), 'utf8');
  const mapFile = path.join(o.out, 'map.json');
  if (o.map && !o.seed && !o.resume) {
    const known = readJson(mapFile, {}).draft;
    if (okId(known) && fs.existsSync(draftPath(known))) o.resume = known;   // the project's map lives on between sessions
    else { if (!fs.existsSync(o.map)) { console.error('No such folder: ' + o.map); process.exit(1); } o.seed = folderMap(o.map, o.depth || 2); }
  }
  if (o.images.length) { const obj = seedObject(o.seed); obj.images = (obj.images || []).concat(o.images.map(loadImage)); o.seed = JSON.stringify(obj); }
  if (!fs.existsSync(APP)) { console.error('Board file missing: ' + APP); process.exit(1); }
  fs.mkdirSync(DRAFTS, { recursive: true });

  if (o.live) {
    const r = await liveCall(o.out, '/api/ping');
    if (r) { console.log(`DRAWPROMPT_LIVE already running at http://127.0.0.1:${r.port}/  Use --update / --say / --inbox, or --stop first to start a different picture.`); return; }
  }

  let port = o.port, done = false, mapSaved = !(o.map && o.seed), seedUsed = false;
  const key = crypto.randomBytes(12).toString('hex'), clients = new Set(), pending = [];
  const mode = o.live ? 'live' : o.serve ? 'serve' : 'agent';
  const session = local => ({ mode, agent: o.agent || '', prompt: o.ask || (o.live && o.say) || '', seed: seedUsed && mode !== 'agent' ? '' : o.seed || '', map: !!o.map, layout: o.layout || '', resume: seedUsed && mode !== 'agent' ? (readJson(STATE, {}).current || '') : o.resume || '', lang: o.lang || '', cwd: local ? process.cwd() : '', current: readJson(STATE, {}).current || '' });
  const send = (res, code, obj) => { const b = Buffer.from(JSON.stringify(obj)); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, 'cache-control': 'no-store' }); res.end(b); };
  const readBody = req => new Promise((ok, bad) => { const chunks = []; let n = 0; req.on('data', c => { n += c.length; if (n > MAX_BODY) { bad(new Error('too large')); req.destroy(); } else chunks.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { bad(e); } }); req.on('error', bad); });
  const quit = code => { try { if (o.live) fs.rmSync(liveFile(o.out), { force: true }); } catch {} process.exit(code); };

  const server = http.createServer(async (req, res) => {
    try {
      const host = String(req.headers.host || ''), ra = req.socket.remoteAddress || '';
      const local = ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1';
      const url = new URL(req.url, 'http://' + (host || 'x')), p = url.pathname, m = req.method;
      let setCookie = null;
      if (local) {
        // refuse anything that is not addressed to this loopback origin (blocks DNS rebinding / cross-site posts)
        const good = [`127.0.0.1:${port}`, `localhost:${port}`];
        if (!good.includes(host)) return send(res, 403, { ok: false, error: 'forbidden host' });
        const origin = req.headers.origin;
        if (origin && !good.some(h => origin === 'http://' + h)) return send(res, 403, { ok: false, error: 'forbidden origin' });
      } else {
        // another device: only with --lan, and only with the secret from the link the user was given
        if (!o.lan) return send(res, 403, { ok: false, error: 'local only' });
        const cookie = /(?:^|;\s*)dpk=([a-f0-9]+)/.exec(String(req.headers.cookie || ''));
        const given = url.searchParams.get('k') || (cookie && cookie[1]) || '';
        if (given.length !== key.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key))) return send(res, 403, { ok: false, error: 'forbidden' });
        const origin = req.headers.origin;
        if (origin && origin !== 'http://' + host) return send(res, 403, { ok: false, error: 'forbidden origin' });
        setCookie = `dpk=${key}; Path=/; HttpOnly; SameSite=Strict`;
      }

      if (m === 'GET' && (p === '/' || p === '/index.html')) { const b = fs.readFileSync(APP); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(setCookie ? { 'set-cookie': setCookie } : {}) }); return res.end(b); }
      if (m === 'GET' && p === '/api/session') return send(res, 200, session(local));
      if (m === 'GET' && p === '/api/drafts') return send(res, 200, listDrafts());
      if (m === 'POST' && p === '/api/state') { const b = await readBody(req); if (okId(b.current)) { writeAtomic(STATE, JSON.stringify({ current: b.current })); if (b.seeded) seedUsed = true;   // a long-lived board must not re-seed a fresh draft on every reload
          if (b.seeded && b.map && !mapSaved) { mapSaved = true; fs.mkdirSync(o.out, { recursive: true }); ensureIgnore(o.out); writeAtomic(mapFile, JSON.stringify({ draft: b.current })); } }
        return send(res, 200, { ok: true }); }
      const dm = p.match(/^\/api\/drafts\/([a-z0-9]+)$/i);
      if (dm && okId(dm[1])) {
        const id = dm[1];
        if (m === 'GET') { if (!fs.existsSync(draftPath(id))) return send(res, 404, { ok: false }); const b = fs.readFileSync(draftPath(id)); res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); return res.end(b); }
        if (m === 'PUT' || m === 'POST') {
          const d = await readBody(req); d.id = id; saveDraft(id, d); writeAtomic(STATE, JSON.stringify({ current: id }));
          return send(res, 200, { ok: true });
        }
        if (m === 'DELETE') { trashDraft(id); return send(res, 200, { ok: true }); }
      }
      if (m === 'GET' && p === '/api/events') {   // live board: the agent's updates stream to the open page
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write('retry: 2000\n\n'); clients.add(res); req.on('close', () => clients.delete(res));
        for (const msg of pending.splice(0)) res.write(`data: ${msg}\n\n`);
        return;
      }
      if (m === 'POST' && p === '/api/say') { const b = await readBody(req); const lines = (Array.isArray(b.lines) ? b.lines : []).map(x => String(x).slice(0, 500)).slice(0, 40); if (lines.length) inboxAdd(o.out, { title: String(b.title || '').slice(0, 80), lines }); return send(res, 200, { ok: true }); }
      if (m === 'POST' && (p === '/api/push' || p === '/api/ping' || p === '/api/stop')) {   // the agent's own CLI only
        if (!local || req.headers['x-dp-key'] !== key) return send(res, 403, { ok: false, error: 'forbidden' });
        if (p === '/api/ping') return send(res, 200, { ok: true });
        if (p === '/api/stop') { send(res, 200, { ok: true }); setTimeout(() => quit(0), 200); return; }
        const msg = JSON.stringify(await readBody(req));
        if (clients.size) for (const c of clients) c.write(`data: ${msg}\n\n`); else { pending.push(msg); if (pending.length > 50) pending.shift(); }
        return send(res, 200, { ok: true, clients: clients.size });
      }
      if (m === 'POST' && p === '/api/submit') {
        const body = await readBody(req);
        const dir = writeResult(o.out, body, !!o.map);
        send(res, 200, { ok: true, dir });
        if (o.live) { inboxAdd(o.out, { result: dir, title: String(body.title || '').slice(0, 80) }); return; }
        if (o.serve) { console.log(`\n[drawprompt] saved ${dir}`); return; }
        if (!done) { done = true; printResult(dir); setTimeout(() => process.exit(0), 400); }
        return;
      }
      send(res, 404, { ok: false, error: 'not found' });
    } catch (e) { try { send(res, 500, { ok: false, error: String(e && e.message || e) }); } catch {} }
  });

  await new Promise((ok, bad) => {
    let tries = 0; const bind = o.lan ? '0.0.0.0' : '127.0.0.1';
    server.on('error', e => { if (e.code === 'EADDRINUSE' && tries++ < 30) { port++; server.listen(port, bind); } else bad(e); });
    server.on('listening', ok);
    server.listen(port, bind);
  });
  const url = `http://127.0.0.1:${port}/`;
  console.error(`[drawprompt] board: ${url}`);
  if (o.lan) {
    const ips = Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
    console.error('[drawprompt] other devices on this network can open the board with this secret link (anyone who has it can read and change the drafts while this runs):');
    for (const ip of ips) console.error(`[drawprompt]   http://${ip}:${port}/?k=${key}`);
    if (!ips.length) console.error('[drawprompt]   (no network address found)');
  }
  if (o.live) {
    fs.mkdirSync(o.out, { recursive: true }); ensureIgnore(o.out);
    writeAtomic(liveFile(o.out), JSON.stringify({ port, pid: process.pid, key }));
    process.on('SIGINT', () => quit(0)); process.on('SIGTERM', () => quit(0));
    setInterval(() => { for (const c of clients) c.write(': keep-alive\n\n'); }, 25000).unref?.();
    console.log(`DRAWPROMPT_LIVE board open at ${url}\nKeep this process running. From another command:  --update <json> | --say "<text>" | --inbox | --stop`);
  } else console.error(o.serve ? '[drawprompt] serving; press Ctrl+C to stop. Results go to ' + o.out : '[drawprompt] waiting for the user to hand the sketch over…');
  if (o.open) openBrowser(url);
  if (!o.serve && !o.live && o.timeout > 0) setTimeout(() => {
    if (done) return;
    console.log(`DRAWPROMPT_TIMEOUT\nThe user has not handed the sketch over after ${o.timeout} min. Nothing is lost: drafts are auto-saved in ${DRAFTS}.\nAsk the user whether they are still drawing; rerun with --resume to reopen the same draft.`);
    process.exit(2);
  }, o.timeout * 60000).unref?.();
}
main().catch(e => { console.error('[drawprompt] ' + (e && e.stack || e)); process.exit(1); });
