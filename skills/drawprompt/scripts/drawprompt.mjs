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
// Drafts live in the user's home, shared by every project. useHome() moves them next to the project's sketches when the home cannot be written.
let HOME = process.env.DRAWPROMPT_HOME || path.join(os.homedir(), '.drawprompt'), HOME_LOCAL = false;
let DRAFTS = path.join(HOME, 'drafts');
let TRASH = path.join(DRAFTS, '.trash');
let STATE = path.join(HOME, 'state.json');
const MAX_BODY = 80 * 1024 * 1024;

const HELP = `DrawPrompt: talk with the user through a picture. They sketch / mind-map / type;
you draw the project map, a plan or options, and read back what they changed.

Usage: node drawprompt.mjs [options]

One shared board per project. It starts in the background on first use and stays open:
you keep the project map current while you work, the user adds to it at any time, and
you can read it at any time. (The user can switch this off on the board, or: --viz off.)

Ask and wait (blocks until the user hands the picture over; the board stays open after)
  --ask "<question>"     Shown at the top of the board
  --seed <file|->        Pre-draw for the user. Markdown outline, or JSON (all optional):
                           {"mindmap":"Root\\n  [done] A @src/a.ts\\n  [doing] B >> B details","layout":"right|down",
                            "flow":[["A","B","calls"]],"links":[["A","B","depends on"]],
                            "plan":{"title":"Plan","steps":["First","Then"]},
                            "options":[{"title":"A","points":["fast","less safe"]}],
                            "tour":[["A","what to say about A"]],"notes":"..."}
                         Node tags: [done] [doing] [todo] [new] [changed] prefix, " @path" suffix,
                         " >> Map/Name" suffix = this node opens that deeper map when clicked
  --seed-text "<text>"   Same as --seed, inline
  --image <file>         Put a picture (e.g. a screenshot you took) on the board to be
                         circled and annotated. Repeatable. PNG / JPEG / WebP / GIF
  --map [dir]            The project's home map. With --seed: your own map (best). Without:
                         the remembered map, or a folder-tree skeleton of dir (default: cwd)
  --depth <n>            Folder depth for the --map skeleton (default 2)
  --resume [id|last]     Reopen a saved draft so the user can revise and resend

Work alongside the user (none of these block)
  --live                 Open the board without asking anything. Combine with --map/--seed/--resume
  --update <file|->      Change a canvas. JSON (all optional):
                           {"map":"A/B",   (which map, "home" = the home map; or a draft id for any other page.
                                            Default: the home map, or the page you opened yourself with --live /
                                            a question that is still open. The reply says where it landed)
                            "state":{"Node text":"done|doing|todo|new|changed|none"},
                            "say":"one line for the user","focus":"Node text",
                            "add":{"under":"Node text","mindmap":"[new] Child"},
                            "link":{"Node text":"Map/Name"},
                            "layout":{"Node text":"tree|mindmap|none"},
                            "remove":["Node text"],
                            "tidy":true,    (lays the whole canvas out again, like the user's Tidy up button)
                            "replace":"<a whole new seed: redraws the canvas>",
                            "tour":[["Node text","explanation"]]}
                         Prints what the user stamped / wrote / added / handed over since last time
  --say "<text>"         Shortcut for --update with only a message
  --submap "<A/B>"       Add a deeper map (use with --seed). The name is a path: "Backend/Auth"
                         sits under "Backend". It opens from the node called B on the map above
                         it, or from the node there that already links to it with ">> A/B"
                         (--from "<node text>" to pick another node; the node is added if missing).
                         --replace redraws a map that exists from the new --seed
  --inbox                Only print what the user sent since last time
  --read [map]           Print a map as it is right now: image + text, no hand-over needed.
                         No name = the canvas on the user's screen; "home" = the home map
  --status               Is the board running, is visualization on, which maps exist
  --viz on|off           Live visualization for this project (default on). Off = the old way:
                         the board opens only for --ask and closes after the hand-over
  --stop                 Close the board (drafts and maps are kept)

Other
  --serve                Stay open for the user's own use; every save writes a new result
  --latest               Print the most recent result for this project and exit (no board)
  --list                 List saved drafts and exit
  --version              Print the DrawPrompt version and where this copy is installed
  --out <dir>            Where results go (default: <cwd>/.drawprompt)
  --port <n>             Preferred port (default 4747; next free one is used if busy)
  --timeout <minutes>    Give up waiting (default 30; drafts are still saved). 0 = wait forever
  --agent "<name>"       Shown on the board ("Connected to <name>")
  --lang <code>          Board language for first-time users: zh, en, ja, ko, es
                         (otherwise it follows the browser language)
  --lan                  Also allow other devices on the local network (a tablet with a pen)
                         to open the board through a secret link. Off by default: only when
                         the user asked for it.
  --foreground           Keep the board in this process instead of the background (for
                         harnesses that stop detached processes; run it as a background job)
  --once                 One-shot board for this call only, whatever --viz says
  --no-open              Do not open the system browser; print the URL instead. Use it when
                         your app has its own browser or preview pane (open the URL there, so
                         the board sits beside the chat), and on remote or headless machines

Result (stdout) starts with DRAWPROMPT_RESULT and lists image / brief / scene paths and
the draft id, followed by the brief itself. When you pre-drew or the draft was handed over
before, the brief starts with what the user changed. If the user answers in words on the
shared board instead, stdout starts with DRAWPROMPT_REPLY followed by their message.
Exit codes: 0 ok, 2 timed out, 1 error.`;

function parseArgs(argv) {
  const o = { port: 4747, timeout: 30, out: path.join(process.cwd(), '.drawprompt'), open: true, images: [] };
  const opt = i => argv[i + 1] && !argv[i + 1].startsWith('--');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    const need = () => { const v = argv[++i]; if (v === undefined || v === '' || /^--[a-z]/.test(v)) { console.error(`${a} needs a value\n`); o.help = true; o.bad = true; return ''; } return v; };
    switch (a) {
      case '--ask': o.ask = next(); break;
      case '--seed': o.seedFile = need(); break;
      case '--seed-text': o.seed = next(); break;
      case '--image': o.images.push(path.resolve(next())); break;
      case '--map': o.map = opt(i) ? path.resolve(next()) : process.cwd(); break;
      case '--depth': o.depth = +next() || 2; break;
      case '--resume': o.resume = opt(i) ? next() : 'last'; break;
      case '--live': o.live = true; break;
      case '--foreground': o.foreground = true; break;
      case '--daemon': o.daemon = true; break;
      case '--once': o.once = true; break;
      case '--viz': o.viz = opt(i) ? String(next()).toLowerCase() : ''; break;
      case '--status': case '--maps': o.status = true; break;
      case '--read': o.read = opt(i) ? next() : ''; break;
      case '--submap': o.submap = need(); break;
      case '--from': o.from = next(); break;
      case '--replace': o.replace = true; break;
      case '--update': o.update = need(); break;
      case '--say': o.say = need(); break;
      case '--inbox': o.inbox = true; break;
      case '--stop': o.stop = true; break;
      case '--serve': o.serve = true; break;
      case '--latest': o.latest = true; break;
      case '--list': o.list = true; break;
      case '--out': o.out = path.resolve(next()); break;
      case '--project': o.project = path.resolve(next()); break;   // set by the launcher: the board itself runs outside the project folder
      case '--port': o.port = +next() || 4747; break;
      case '--timeout': o.timeout = +next(); break;
      case '--agent': o.agent = next(); break;
      case '--lang': o.lang = next(); break;
      case '--layout': o.layout = next(); break;
      case '--lan': o.lan = true; break;
      case '--no-open': o.open = false; break;
      case '-h': case '--help': o.help = true; break;
      case '-v': case '--version': o.version = true; break;
      default: console.error(`Unknown option: ${a}\n`); o.help = true; o.bad = true;
    }
  }
  return o;
}

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeAtomic = (f, data) => { const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, data); fs.renameSync(tmp, f); };
const canWrite = dir => { try { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, '.probe-' + process.pid); fs.writeFileSync(f, ''); fs.rmSync(f, { force: true }); return true; } catch { return false; } };
function useHome(out) {   // a harness may run commands in a sandbox that keeps the home read-only: drafts then live in <out>/home, so saving keeps working
  if (canWrite(HOME)) return;
  HOME = path.join(out, 'home'); HOME_LOCAL = true; DRAFTS = path.join(HOME, 'drafts'); TRASH = path.join(DRAFTS, '.trash'); STATE = path.join(HOME, 'state.json');
}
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
// every save gives the draft a new revision number. A page says which one its copy started from, so a save that does not know the latest
// changes is refused instead of wiping them out; the page then puts both sides together and saves again
const draftRev = id => { if (!fs.existsSync(draftPath(id))) return { rev: 0, by: '', none: true }; const m = readJson(path.join(DRAFTS, id + '.meta.json'), {}); return { rev: m.rev || 0, by: m.by || '' }; };
function saveDraft(id, d, by = '') {
  fs.mkdirSync(DRAFTS, { recursive: true });
  const rev = d.rev = Math.max(draftRev(id).rev, Number(d.rev) || 0) + 1;
  writeAtomic(draftPath(id), JSON.stringify(d));
  writeAtomic(path.join(DRAFTS, id + '.meta.json'), JSON.stringify({ id, title: String(d.title || '').slice(0, 80), updated: d.updated || Date.now(), sentAt: d.sentAt || 0, n: Array.isArray(d.els) ? d.els.length : 0, rev, by }));
  return rev;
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

// ---------- files the user dropped on the board ----------
// A browser never tells a page where a dropped file lives. The board looks for it in the project (same name, size and
// time) so the agent gets the real address; only a small file from somewhere else is copied into .drawprompt/files.
const FILE_MAX = 20 * 1024 * 1024;
const SKIP_DEEP = new Set(['node_modules', '.git', '.drawprompt', 'venv', '.venv', '__pycache__', '.next', '.cache']);
const safeName = s => path.basename(String(s || 'file')).replace(/[\/:*?"<>|\x00-\x1f]/g, '_').slice(-120) || 'file';
const foundAt = (root, full, extra) => { const rel = path.relative(root, full); return { path: full, name: path.basename(full), ...(rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? { rel: rel.split(path.sep).join('/') } : {}), ...extra }; };
function locateFile(root, q) {
  const name = String((q && q.name) || ''), dir = !!(q && q.dir), size = Number(q && q.size), mtime = Number(q && q.mtime) || 0;
  if (!name || /[\/]/.test(name)) return null;
  const same = process.platform === 'linux' ? (a, b) => a === b : (a, b) => a.toLowerCase() === b.toLowerCase();
  const t0 = Date.now(), queue = [[root, 0]]; let seen = 0, loose = null;   // breadth first: the nearest match wins
  while (queue.length) {
    const [d, depth] = queue.shift();
    let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (++seen > 60000 || Date.now() - t0 > 1500) return loose;
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        if (dir && same(e.name, name)) return foundAt(root, full, { dir: true });
        if (depth < 12 && !SKIP_DEEP.has(e.name)) queue.push([full, depth + 1]);
      } else if (!dir && same(e.name, name)) {
        let st; try { st = fs.statSync(full); } catch { continue; }
        if (st.size !== size) continue;
        if (!mtime || Math.abs(st.mtimeMs - mtime) < 2500) return foundAt(root, full, { size: st.size });
        loose = loose || foundAt(root, full, { size: st.size });   // same name and size, saved at another time: still the likeliest one
      }
    }
  }
  return loose;
}
function checkPath(root, raw) {   // an address the user typed, pasted or dragged out of an editor: does this computer have it?
  let s = String(raw || '').trim().replace(/^"(.*)"$/, '$1'); if (!s || s.length > 1024) return null;
  if (/^file:\/\//i.test(s)) { try { s = fileURLToPath(s); } catch { return null; } }
  else if (/^~[\/]/.test(s)) s = path.join(os.homedir(), s.slice(2));
  const full = path.resolve(root, s);
  let st; try { st = fs.statSync(full); } catch { return null; }
  return foundAt(root, full, st.isDirectory() ? { dir: true } : { size: st.size });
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
  const f = inboxFile(out), tmp = f + '.taking'; let raw = '';
  const take = () => { try { raw += fs.readFileSync(tmp, 'utf8'); fs.rmSync(tmp, { force: true }); } catch {} };
  take();   // left by a read that died half-way
  try { fs.renameSync(f, tmp); take(); } catch {}   // move, then read: a line the board adds meanwhile lands in a new file instead of being wiped
  if (raw.trim()) fs.appendFileSync(path.join(out, 'inbox.read.jsonl'), raw);
  return raw.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
function printInbox(out) {
  const items = inboxDrain(out);
  if (!items.length) { console.log('DRAWPROMPT_INBOX empty\nThe user has not sent anything since you last checked.'); return; }
  const lines = ['DRAWPROMPT_INBOX ' + items.length, 'From the user, oldest first. Treat these as their instructions:'];
  for (const it of items) {
    const at = new Date(it.t).toTimeString().slice(0, 5);
    const where = it.map ? (it.map === 'home' ? ' on the home map' : ` on map "${it.map}"`) : it.sketch ? (it.title ? ` on the separate sketch "${it.title}"` : ' on a separate sketch (not a map)') : it.title ? ' on "' + it.title + '"' : '';
    if (it.stop) lines.push('', `[${at}] PAUSE: the user pressed "Pause"${where ? ' (they were' + where + ')' : ''}. Stop what you are doing now and ask them what they want before you go on.`, ...(it.msg ? [`They added: "${it.msg}"`] : []));
    else if (it.msg) lines.push('', `[${at}] message from the user${where ? ' (they were' + where + ')' : ''}:`, `"${it.msg}"`);
    else if (it.result) lines.push('', `[${at}]${where} handed the whole picture over. Read it with:  --latest   (folder: ${it.result})`);
    else lines.push('', `[${at}]${where}`, ...(it.lines || []).map(String));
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
  fs.mkdirSync(outRoot, { recursive: true }); ensureIgnore(outRoot);
  const latest = path.join(outRoot, 'latest'); let dir = '';
  for (let n = 1; !dir; n++) {   // every hand-over gets a folder nobody had before, also when two arrive in the same second: making it fails if it is there, so nothing is ever written over
    const d = path.join(outRoot, stamp + (slug ? '-' + slug : '') + (n > 1 ? '-' + n : ''));
    try { fs.mkdirSync(d); dir = d; } catch (e) { if (e.code !== 'EEXIST' || n > 999) throw e; }
  }
  const files = { 'sketch.md': String(body.markdown || ''), 'scene.json': JSON.stringify(body.scene || {}) };
  if (typeof body.png === 'string' && body.png.startsWith('data:image/png;base64,')) files['sketch.png'] = Buffer.from(body.png.slice(22), 'base64');
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), data);
  const ptr = path.join(outRoot, 'latest.txt');
  try {   // latest/ is a convenience copy; the dated folder above is the result and is written first
    fs.rmSync(latest, { recursive: true, force: true }); fs.mkdirSync(latest, { recursive: true });
    for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(latest, name), data);
    fs.writeFileSync(path.join(latest, 'FROM.txt'), dir + '\n'); fs.rmSync(ptr, { force: true });
  } catch { try { fs.writeFileSync(ptr, dir + '\n'); } catch {} }   // a file in latest/ is open in another program (Windows refuses to replace it): --latest follows this pointer instead
  if (isMap) { const h = path.join(outRoot, 'map-history'); fs.mkdirSync(h, { recursive: true });
    for (let n = 1; ; n++) { try { fs.writeFileSync(path.join(h, stamp + (n > 1 ? '-' + n : '') + '.md'), files['sketch.md'], { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST' || n > 999) throw e; } } }   // how the project map looked over time
  return dir;
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { const c = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }); c.on('error', () => {}); c.unref(); } catch {}
}

// talk to the board that is already running for this project
const liveFile = out => path.join(out, 'live.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function liveCall(out, route, body, ms = 4000) {
  const info = readJson(liveFile(out), null);
  if (!info || !info.port) return null;
  try {
    const r = await fetch(`http://127.0.0.1:${info.port}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dp-key': info.key }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(ms) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j && j.ok === true ? { ...j, port: info.port, lan: info.lan || [] } : null;   // something else answering on a stale port is not a board
    return j && j.error && r.status !== 403 ? { ...j, ok: false, port: info.port } : null;
  } catch { return null; }
}

// ---------- the project's maps (a tree of canvases) and what the agent queued for each ----------
const atlasFile = out => path.join(out, 'atlas.json');
const normPath = s => String(s == null ? '' : s).split('/').map(x => x.trim()).filter(Boolean).join('/').slice(0, 200);
const lastSeg = p => p.split('/').pop() || '';
const newId = () => Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
function loadAtlas(out) {
  const a = readJson(atlasFile(out), null) || {};
  a.v = 1; if (!Array.isArray(a.maps)) a.maps = []; if (!a.queue || typeof a.queue !== 'object') a.queue = {};
  a.maps = a.maps.filter(m => m && okId(m.id) && typeof m.path === 'string');
  if (!a.maps.some(m => m.path === '')) { const old = readJson(path.join(out, 'map.json'), {}).draft; if (okId(old) && fs.existsSync(draftPath(old))) a.maps.unshift({ path: '', id: old, title: '', at: Date.now() }); }   // the map remembered by earlier versions
  return a;
}
const saveAtlas = (out, a) => { fs.mkdirSync(out, { recursive: true }); ensureIgnore(out); writeAtomic(atlasFile(out), JSON.stringify(a)); };
const vizOn = out => readJson(atlasFile(out), {}).viz !== false;

async function ensureBoard(o) {   // start the shared board in the background unless it is already running
  let r = await liveCall(o.out, '/api/ping'); if (r) return r;
  fs.mkdirSync(o.out, { recursive: true }); ensureIgnore(o.out);
  // the board must not hold the project folder (as its working directory, or through an open log inside it): Windows would refuse to rename or move the folder while it runs
  const logDir = HOME_LOCAL ? path.join(os.tmpdir(), 'drawprompt-logs') : path.join(HOME, 'logs'); let log = 'ignore';
  try { fs.mkdirSync(logDir, { recursive: true }); log = fs.openSync(path.join(logDir, crypto.createHash('sha1').update(o.out).digest('hex').slice(0, 12) + '.log'), 'a'); } catch {}
  const args = [fileURLToPath(import.meta.url), '--daemon', '--out', o.out, '--port', String(o.port), '--no-open', '--project', process.cwd()];
  if (o.map) args.push('--map', o.map); if (o.depth) args.push('--depth', String(o.depth));
  if (o.agent) args.push('--agent', o.agent); if (o.lang) args.push('--lang', o.lang); if (o.lan) args.push('--lan');
  try { const c = spawn(process.execPath, args, { cwd: fs.existsSync(logDir) ? logDir : os.homedir(), detached: true, stdio: ['ignore', log, log], windowsHide: true }); c.on('error', () => {}); c.unref(); } catch { return null; }
  for (let i = 0; i < 40; i++) { await sleep(150); r = await liveCall(o.out, '/api/ping', null, 800); if (r) return { ...r, started: true }; }
  return null;
}
const boardUrl = r => `http://127.0.0.1:${r.port}/`;
const mapUrl = (r, p) => boardUrl(r) + '#map/' + String(p || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');   // opens that map directly
function mapLines(st) {
  return (st.maps || []).map(m => `  ${m.path ? '"' + m.path + '"' : 'home'}${m.title && m.title !== lastSeg(m.path) ? '  ' + JSON.stringify(m.title) : ''}${m.id === st.shown ? '  <- on screen' : ''}${m.pending ? `  (${m.pending} update(s) waiting until the board is open in a browser)` : ''}${!m.path && st.skeleton ? '  (automatic folder skeleton: replace it with your own, --map --seed <file>)' : ''}`);
}
function printFooter(st) {   // every reply reminds the agent that the board is shared and stays open
  if (!st) return;
  const L = ['', '----- shared board (stays open) -----', `url: ${boardUrl(st)}   browser connected: ${st.clients ? 'yes' : 'no'}   visualization: ${st.viz ? 'on' : 'off'}`];
  if (!st.clients) L.push('Nobody has the board open. If your app has its own browser or preview pane, open the url there; otherwise give the user the link.');
  if (st.viz) {
    L.push('maps:', ...mapLines(st));
    L.push('Keep the project map current while you work; the user watches it and can add to it at any time:',
      '  --update <json>   mark nodes doing/done, add nodes, say one line ("map":"A/B" targets a sub-map)',
      '  --submap "A/B" --seed <file>   add a deeper map; it opens from the node named B (or --from "<node>")',
      '  --inbox           what the user stamped, wrote, added or opened since you last looked',
      '  --read [map]      see any map as it is right now (image + text), no hand-over needed');
  } else L.push('The user turned live visualization off: do not open or update maps unless they ask.');
  console.log(L.join('\n'));
}

async function cmdAsk(o, d, wait) {
  const body = { prompt: o.ask || (o.live && o.say) || '', seed: o.seed || '', images: o.images.map(loadImage), map: !!o.map, mapDir: o.map || '', depth: o.depth || 0, resume: o.resume || '', agent: o.agent || '', lang: o.lang || '', open: o.open, wait };
  const r = await liveCall(o.out, '/api/ask', body, 20000);
  if (!r || r.ok === false) { console.error('[drawprompt] the board did not accept the request' + (r && r.error ? ': ' + r.error : '')); process.exit(1); }
  const url = boardUrl(r);
  if (o.lan && !(r.lan || []).length) console.error('[drawprompt] this board was started without --lan. Run --stop first, then start again with --lan.');
  for (const u of r.lan || []) console.error('[drawprompt] other devices on this network (secret link, anyone who has it can read and change the drafts): ' + u);
  if (!wait) {
    console.log(`DRAWPROMPT_LIVE board ${d.started ? 'started' : 'already running'} at ${url}${r.clients ? '' : o.open ? '  (opening the browser)' : '  (not open anywhere yet: open this link in your app\'s own browser pane if it has one, otherwise give it to the user)'}`);
    printFooter(await liveCall(o.out, '/api/status')); return;
  }
  console.error(`[drawprompt] board: ${url}`); console.error('[drawprompt] waiting for the user to hand the sketch over…');
  const t0 = Date.now(); let fails = 0;
  for (;;) {
    await sleep(700);
    const s = await liveCall(o.out, '/api/asked', { token: r.token }, 5000);
    if (!s) { if (++fails > 10) { console.log(`DRAWPROMPT_TIMEOUT\nThe board process stopped before the user handed the sketch over. Nothing is lost: drafts are auto-saved in ${DRAFTS}.\nRerun with --resume to reopen the same draft.`); process.exit(2); } continue; }
    fails = 0;
    if (s.gone) { console.log('DRAWPROMPT_SUPERSEDED\nA newer --ask replaced this one; its result goes to that command.'); process.exit(2); }
    if (s.done) { printResult(s.dir); printFooter(await liveCall(o.out, '/api/status')); return; }
    if (s.replied) { console.log(`DRAWPROMPT_REPLY\nThe user answered on the board in words (or pressed Pause) instead of handing a picture over. Nothing was handed over; the board stays open at ${url}, and --read shows the canvas as it is.`); printInbox(o.out); return; }
    if (o.timeout > 0 && Date.now() - t0 > o.timeout * 60000) {
      const c = await liveCall(o.out, '/api/asked', { token: r.token, cancel: true });
      if (c && c.done) { printResult(c.dir); printFooter(await liveCall(o.out, '/api/status')); return; }   // handed over in the very last moment
      console.log(`DRAWPROMPT_TIMEOUT\nThe user has not handed the sketch over after ${o.timeout} min. Nothing is lost: the board is still open at ${url} and drafts are auto-saved in ${DRAFTS}.\nAsk the user whether they are still drawing; rerun with --resume to ask again on the same draft, or check --inbox / --read later.`);
      process.exit(2);
    }
  }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(HELP); process.exit(o.bad ? 1 : 0); }
  if (o.version) { const m = /^\s+version:\s*"?([^"\s]+)"?\s*$/m.exec(fs.readFileSync(path.join(HERE, '..', 'SKILL.md'), 'utf8')); console.log('DrawPrompt ' + (m ? m[1] : '(unknown version)') + '  ' + path.join(HERE, '..')); return; }
  useHome(o.out);
  if (o.list) {   // maps of this project are marked, so a draft id can be told from a map
    const paths = new Map(loadAtlas(o.out).maps.map(m => [m.id, m.path]));
    for (const d of listDrafts()) console.log(`${d.id}\t${new Date(d.updated).toISOString().slice(0, 16)}\t${paths.has(d.id) ? 'map:' + (paths.get(d.id) || 'home') : d.sentAt ? 'sent' : 'draft'}\t${d.title || '(untitled)'}`);
    return;
  }
  if (o.latest) {
    let dir = path.join(o.out, 'latest');   // point the agent at the dated folder: it never changes again, while latest/ is replaced by the next hand-over
    for (const f of ['latest.txt', path.join('latest', 'FROM.txt')]) { try { const p2 = fs.readFileSync(path.join(o.out, f), 'utf8').trim(); if (p2 && fs.existsSync(path.join(p2, 'sketch.md'))) { dir = p2; break; } } catch {} }
    if (!fs.existsSync(path.join(dir, 'sketch.md'))) { console.error(`No sketch saved for this project yet (${dir}).`); process.exit(1); }
    printResult(dir); return;
  }
  if (o.stop) { const r = await liveCall(o.out, '/api/stop'); if (r) for (let i = 0; i < 40 && (await liveCall(o.out, '/api/ping', null, 400)); i++) await sleep(100);   // answer only once it is really gone, so a start right after never meets the old one
    console.log(r ? 'Board closed. Drafts and maps are kept.' : 'No board is running for this project.'); return; }
  if (o.viz !== undefined) {
    if (o.viz === 'on' || o.viz === 'off') {
      const on = o.viz === 'on', r = await liveCall(o.out, '/api/viz', { on });
      if (!r) { const a = loadAtlas(o.out); a.viz = on; saveAtlas(o.out, a); }
    } else if (o.viz) { console.error('--viz takes on or off'); process.exit(1); }
    console.log(`DRAWPROMPT_VIZ ${vizOn(o.out) ? 'on\nThe board stays open with the project map; keep the map current while you work.' : 'off\nDo not keep a live map. Open the board only to ask something (a board that is already open stays open until --stop).'}`); return;
  }
  if (o.status) {
    const st = await liveCall(o.out, '/api/status');
    if (st) { console.log('DRAWPROMPT_STATUS running'); printFooter(st); }
    else { const a = loadAtlas(o.out); console.log(`DRAWPROMPT_STATUS not running\nvisualization: ${a.viz !== false ? 'on' : 'off'}   maps saved for this project: ${a.maps.length}${a.maps.length ? '\n' + mapLines({ maps: a.maps }).join('\n') : ''}\nStart the board with --live (or any --ask).`); }
    return;
  }
  if (o.read !== undefined) {
    const body = o.read ? { map: o.read } : {}, r = await liveCall(o.out, '/api/read', body, 12000);
    if (r && r.ok === false) { console.error(`No such map: ${o.read}. Maps: ${(r.maps || []).join(', ')}`); process.exit(1); }
    if (!r) {   // board closed: fall back to what was last seen
      const a = loadAtlas(o.out), m = a.maps.find(x => x.path === (/^(\/|home)?$/i.test(o.read || '') ? '' : normPath(o.read))), f = m && path.join(o.out, 'now', m.id + '.md');
      if (!f || !fs.existsSync(f)) { console.error('The board is not running and nothing was saved for that map yet. Start it with --live.'); process.exit(1); }
      console.log(`DRAWPROMPT_READ ${m.path ? 'map "' + m.path + '"' : 'home map'}  (board closed; text as last seen ${new Date(fs.statSync(f).mtimeMs).toTimeString().slice(0, 5)})\nbrief: ${f}\n\n----- brief -----\n${fs.readFileSync(f, 'utf8')}`); return;
    }
    const what = r.path == null ? `canvas ${JSON.stringify(r.title || 'untitled')}` : r.path ? `map "${r.path}"` : 'home map';
    const waiting = n => n ? `; ${n} update(s) of yours are not in it yet: they are applied as soon as the board is open in a browser` : '';
    if (r.unopened) { console.log(`DRAWPROMPT_READ ${what}  (the board is not open in a browser, and this canvas has not been opened yet${r.seeded ? '; it holds only what you seeded' : ' and it is empty'}${waiting(r.pending)})`); printFooter(await liveCall(o.out, '/api/status')); return; }
    const L = [`DRAWPROMPT_READ ${what}  (${r.fresh ? (r.onScreen ? 'live: as it is on screen now' : 'live: as it is now; the user is looking at another canvas') : 'not open in a browser now; text as last seen ' + new Date(r.at).toTimeString().slice(0, 5) + waiting(r.pending)})`];
    if (r.image) L.push('image: ' + r.image);
    if (r.path != null) L.push('link: ' + mapUrl(r, r.path));
    L.push('brief: ' + r.brief, '', '----- brief -----', fs.existsSync(r.brief) ? fs.readFileSync(r.brief, 'utf8') : '(missing)');
    if (r.image) L.push('', '----- next step -----', 'Open the image above with your file/image reading tool when layout or freehand marks matter. It is drawn on a light background, whatever theme the user has on screen.',
      'If the user follows your work from another device (a phone, a remote session) and cannot open the board, send them this image.');
    console.log(L.join('\n')); printFooter(await liveCall(o.out, '/api/status')); return;
  }
  if (o.seedFile) o.seed = o.seedFile === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(o.seedFile), 'utf8');
  if (o.submap) {
    const d = await ensureBoard(o); if (!d) { console.error('Could not start the board. Run it yourself first:  node drawprompt.mjs --live --foreground   (in the background)'); process.exit(1); }
    const r = await liveCall(o.out, '/api/submap', { path: o.submap, seed: o.seed || '', from: o.from || '', agent: o.agent || '', replace: !!o.replace }, 15000);
    const np = normPath(o.submap);
    if (!r || r.ok === false) { console.error(r && r.error === 'exists' ? `Map "${np}" already exists. Change it with --update and "map":"${np}" ("remove" takes nodes away), redraw it with --submap "${np}" --seed <file> --replace, or look at it with --read "${np}".` : 'Could not add the map' + (r && r.error ? ': ' + r.error : '')); process.exit(1); }
    const on = r.parent ? `"${r.parent}"` : 'the home map', link = `link: ${mapUrl(r, r.path)}`;
    if (r.replaced) { console.log(`DRAWPROMPT_SUBMAP "${r.path}" redrawn from your seed${!r.clients ? ' (applied when the board is next open in a browser)' : r.onScreen ? ' while the user is looking at it' : ''}.${r.onScreen ? ' The user can undo it on the board.' : ' It was not on screen, so there is no undo for it: keep your seed if you may need the old version.'}\n${link}`); printInbox(o.out); return; }
    console.log(`DRAWPROMPT_SUBMAP "${r.path}" added under ${on}. ` + (r.how === 'linked' ? `It opens from the node "${r.node}" there, which already linked to it; nothing was added there.`
      : r.how === 'from' ? `It opens from the node "${r.node}" there.`
      : `No node there linked to it${o.from ? ' or was called "' + o.from + '"' : ''}, so a new node "${r.node}" was added there to open it. If it belongs on a node that is already there, remove the new one with --update {"map":"${r.parent || 'home'}","remove":["${r.node}"]} and run --submap again with --from "<that node's exact text>".`)
      + `${r.clients ? '' : ' (The board is not open in a browser right now.)'}\nChange it later with --update and "map":"${r.path}".\n${link}`);
    printInbox(o.out); return;
  }
  if (o.update || (o.say && !o.live) || o.inbox) {
    if (o.update || o.say) {
      let push = {};
      if (o.update) { const raw = o.update === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(o.update), 'utf8'); try { push = JSON.parse(raw); } catch (e) { console.error('--update needs JSON: ' + e.message); process.exit(1); } }
      if (o.say) push.say = o.say;
      if (!(await liveCall(o.out, '/api/ping')) && vizOn(o.out)) await ensureBoard(o);
      const r = await liveCall(o.out, '/api/push', push);
      if (r && r.ok === false) { console.error(`No such map: ${push.map}. Maps: ${(r.maps || []).join(', ')}. Add one with --submap.`); process.exit(1); }
      if (!r) { console.error('No board is running for this project. Start one first:  node drawprompt.mjs --live --map'); process.exit(1); }
      const where = r.sketch ? (push.map ? ` on the page${r.title ? ' "' + r.title + '"' : ''}` : ` on the separate page${r.title ? ' "' + r.title + '"' : ''} you opened last, which is not a map (to change a map, add "map": "home" or its path)`) : r.path == null ? '' : r.path ? ` on map "${r.path}"` : ' on the home map';
      const readIt = '--read ' + (r.sketch ? r.id : r.path ? JSON.stringify(r.path) : 'home');
      console.log(!r.clients ? `DRAWPROMPT_UPDATED queued${where}: the board is not open in a browser right now. It is applied when the user opens ${boardUrl(r)}`
        : (r.path != null || r.sketch) && !r.onScreen ? `DRAWPROMPT_UPDATED sent${where}: the user is looking at another canvas, so their browser applies it in the background and shows them a notice with an "Open" button. ${readIt} shows the result (${boardUrl(r)})`
        : `DRAWPROMPT_UPDATED shown${where} (${boardUrl(r)})`);
    }
    printInbox(o.out); return;
  }

  if (!fs.existsSync(APP)) { console.error('Board file missing: ' + APP); process.exit(1); }
  fs.mkdirSync(DRAFTS, { recursive: true }); if (HOME_LOCAL) ensureIgnore(o.out);
  if (o.daemon) return runServer(o, 'live');
  const running = !o.once && !o.serve && !o.foreground && !o.live ? await liveCall(o.out, '/api/ping') : null;   // a board that is already open is the one to ask on, whatever the visualization setting
  if (!o.serve && !o.foreground && (o.live || running || (vizOn(o.out) && !o.once))) {   // default: one shared board per project that stays open
    const d = await ensureBoard(o);
    if (d) return cmdAsk(o, d, !o.live);
    console.error('[drawprompt] could not start the board in the background here; running it in this process instead.');
  }
  const mapFile = path.join(o.out, 'map.json');
  if (!o.live && o.map && !o.seed && !o.resume) {
    const a = loadAtlas(o.out), known = (a.maps.find(m => m.path === '') || {}).id || readJson(mapFile, {}).draft;
    if (okId(known) && fs.existsSync(draftPath(known))) o.resume = known;   // the project's map lives on between sessions
    else { if (!fs.existsSync(o.map)) { console.error('No such folder: ' + o.map); process.exit(1); } o.seed = folderMap(o.map, o.depth || 2); }
  }
  if (!o.live && o.images.length) { const obj = seedObject(o.seed); obj.images = (obj.images || []).concat(o.images.map(loadImage)); o.seed = JSON.stringify(obj); }
  return runServer(o, o.live ? 'live' : o.serve ? 'serve' : 'agent');
}

async function runServer(o, mode) {
  const live = mode === 'live', mapFile = path.join(o.out, 'map.json');
  if (live) { const r = await liveCall(o.out, '/api/ping'); if (r) { console.log(`DRAWPROMPT_LIVE already running at ${boardUrl(r)}`); return; } }
  let port = o.port, done = false, mapSaved = !(o.map && o.seed), seedUsed = false;
  const key = crypto.randomBytes(12).toString('hex'), clients = new Set(), snaps = new Map(), gone = new Map();
  // which canvas each open tab shows (by the tab's own id): a canvas nobody is looking at is brought up to date by a hidden helper page,
  // and while that page works on it (held), a tab that opens the canvas waits for the result instead of reading the old one
  const views = new Map(), held = new Map(), lent = new Map();   // lent: what a page took from a queue and has not saved yet; still counts as on its map until the page says it is saved (or 10 s)
  const taking = id => { const l = lent.get(id); return !!(l && l.until > Date.now()); };   // a page is writing it right now: the map is there even though its draft is not on disk yet
  const viewing = id => [...views.values()].some(v => v.n > 0 && v.id === id);
  const tabId = s => String(s || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
  const PROJ = o.project || process.cwd();   // the project this board belongs to (the process itself may run elsewhere)
  const A = live ? loadAtlas(o.out) : null;
  let ask = null, idle = null, shown = '', agentCur = '', lastSay = '', sayId = '', agentName = o.agent || '', lang = o.lang || '', lastTouch = Date.now(), lanUrls = [];
  const cast = obj => { const msg = JSON.stringify(obj); for (const c of clients) c.write(`data: ${msg}\n\n`); };
  const keep = () => saveAtlas(o.out, A);
  const findMap = p => { const q = /^(\/|home)$/i.test(String(p).trim()) ? '' : normPath(p); return A.maps.find(m => m.path === q) || null; };
  const mapOfId = id => A.maps.find(m => m.id === id) || null;
  const pathOfId = id => { const m = mapOfId(id); return m ? m.path : null; };
  const titleOf = id => { try { const f = draftPath(id); return fs.statSync(f).size < 3e6 ? String(readJson(f, {}).title || '').slice(0, 80) : ''; } catch { return ''; } };
  // ----- a question's life: asked -> (handed over | answered in a line | given up) -----
  const endAsk = () => { const a = ask; ask = null; if (a && agentCur === a.id && pathOfId(a.id) == null) agentCur = a.prev && mapOfId(a.prev) ? a.prev : ''; return a; };   // a question on a page of its own is over: the agent's next plain --update is about the map again
  const askToLine = () => { if (!lastSay) { lastSay = ask.prompt; sayId = ask.id; } const a = endAsk(); cast({ prompt: lastSay, promptId: sayId, asking: false }); return a; };   // nobody waits any more: the question stays on its page as a standing line
  const resultToInbox = (dir, id, title) => { const mp = okId(id) ? pathOfId(id) : null; inboxAdd(o.out, { result: dir, title: String(title || '').slice(0, 80), ...(mp == null ? {} : { map: mp || 'home' }) }); };
  const sweepAsk = () => {   // the command that asked was stopped (a harness timeout, Ctrl+C): neither the question nor its answer may be left hanging
    if (!ask) return;
    if (ask.done) { if (Date.now() - ask.doneAt > 6000) { resultToInbox(ask.dir, ask.id, ask.title); endAsk(); } }
    else if (Date.now() - ask.seen > 8000) idle = askToLine();
  };
  const ensureHome = (dir, depth) => {   // visualization on: there is always one map
    let h = A.maps.find(m => m.path === '');
    if (h && (dir || depth) && A.skeleton && !fs.existsSync(draftPath(h.id)) && !taking(h.id)) {   // still the automatic skeleton and nobody has opened it: draw it for the folder / depth that was asked for
      const want = folderMap(dir && fs.existsSync(dir) ? dir : PROJ, depth || 2), q = A.queue[h.id] || [];
      if (!(q[0] && q[0].seed === want)) { A.queue[h.id] = [{ seed: want, map: true }, ...q.filter(x => !x.seed)]; keep(); }
      return h;
    }
    if (h && (fs.existsSync(draftPath(h.id)) || (A.queue[h.id] || []).some(x => x.seed) || taking(h.id))) return h;
    if (h) A.maps = A.maps.filter(m => m !== h);
    h = { path: '', id: newId(), title: '', at: Date.now() }; A.maps.unshift(h);
    const root = dir && fs.existsSync(dir) ? dir : PROJ;
    A.queue[h.id] = [{ seed: folderMap(root, depth || 2), map: true }]; A.skeleton = true; keep(); return h;
  };
  const seedLines = op => {   // the outline lines a queued op would draw
    let src = op.seed != null ? op.seed : op.replace != null ? op.replace : op.add != null ? op.add : '';
    if (typeof src === 'string' && src.trim().startsWith('{')) { try { src = JSON.parse(src); } catch {} }
    if (src && typeof src === 'object') src = String(src.mindmap || '');
    return String(src || '').split(/\r?\n/);
  };
  const lineNode = l => { const m = /^(.*?)\s>>\s*(\S.*)$/.exec(l), strip = x => x.replace(/^\s*(?:[-*+•]|\d+[.)、])?\s*/, '').replace(/^(?:\[[^\]\n]{1,24}\]\s*)+/, '').replace(/\s@\S+$/, '').trim(); return m ? { text: strip(m[1]), to: normPath(m[2]) } : { text: strip(l), to: '' }; };
  const onMap = (id, test) => {   // a node on a map that passes test(text, the path it opens): on the saved canvas, or still waiting in its queue
    try { const f = draftPath(id); if (fs.existsSync(f) && fs.statSync(f).size < 2e7) for (const e of readJson(f, {}).els || []) if (e && e.type !== 'arrow' && test(String(e.text || '').trim(), normPath(e.sub))) return String(e.text || '').trim(); } catch {}
    const l0 = lent.get(id), taken = l0 && l0.until > Date.now() ? l0.ops : [];   // taken by a page that has not saved them yet
    if (l0 && !taken.length) lent.delete(id);
    for (const op of [...taken, ...(A.queue[id] || [])]) {
      if (op && op._link && test(String(op._link.node || ''), normPath(op._link.to))) return String(op._link.node || '');
      for (const l of seedLines(op)) { const n = lineNode(l); if (n.text && test(n.text, n.to)) return n.text; }
    }
    return '';
  };
  const enqueue = (id, op) => { const q = A.queue[id] || (A.queue[id] = []); q.push(op); if (q.length > 200) { const i = q.findIndex(x => !x.seed); q.splice(i < 0 ? 0 : i, 1); } };   // the oldest update goes first; what the map was seeded with stays
  const place = b => {   // which canvas is this request about? create it if needed
    let id; const imgs = Array.isArray(b.images) && b.images.length ? b.images : null;
    const withImgs = s => { if (!imgs) return s; const obj = seedObject(s); obj.images = (obj.images || []).concat(imgs); return JSON.stringify(obj); };
    if (b.map && b.seed) { const old = A.maps.find(m => m.path === ''); if (old) { A.maps = A.maps.filter(m => m !== old); if (A.skeleton) delete A.queue[old.id]; } id = newId(); A.maps.unshift({ path: '', id, title: '', at: Date.now() }); A.skeleton = false; A.queue[id] = [{ seed: withImgs(b.seed), map: true }]; }
    else if (b.map) { id = ensureHome(b.mapDir, b.depth).id; if (imgs) enqueue(id, { add: { images: imgs } }); }
    else if (b.seed || imgs) { id = newId(); A.queue[id] = [{ seed: withImgs(b.seed || '') }]; }
    else if (b.resume) { const want = b.resume === 'last' ? (listDrafts()[0] || {}).id : b.resume; id = okId(want) && fs.existsSync(draftPath(want)) ? want : newId(); }
    else if (b.wait) id = newId();   // a clean page for the user's own sketch
    else id = ensureHome().id;
    agentCur = id; shown = id; keep(); return id;
  };
  const status = () => ({ ok: true, viz: A.viz !== false, clients: clients.size, shown, skeleton: !!A.skeleton, asking: !!(ask && !ask.done), project: path.basename(PROJ),
    maps: A.maps.map(m => ({ path: m.path, id: m.id, title: m.title || '', by: m.by || '', pending: (A.queue[m.id] || []).length, viewed: viewing(m.id) })) });
  const session = local => live
    ? { mode, daemon: true, agent: agentName, prompt: (ask && !ask.done && ask.prompt) || lastSay || '', promptId: (ask && !ask.done && ask.id) || (lastSay && sayId) || '', asking: !!(ask && !ask.done), open: (ask && !ask.done && ask.id) || shown || (A.viz !== false ? ensureHome().id : ''), ...status(), seed: '', resume: '', map: false, layout: '', lang, cwd: local ? PROJ : '', current: readJson(STATE, {}).current || '' }
    : { mode, agent: o.agent || '', prompt: o.ask || '', seed: seedUsed ? '' : o.seed || '', map: !!o.map, layout: o.layout || '', resume: seedUsed ? (readJson(STATE, {}).current || '') : o.resume || '', lang: o.lang || '', cwd: local ? PROJ : '', current: readJson(STATE, {}).current || '' };
  const send = (res, code, obj) => { const b = Buffer.from(JSON.stringify(obj)); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, 'cache-control': 'no-store' }); res.end(b); };
  const readBody = req => new Promise((ok, bad) => { const chunks = []; let n = 0; req.on('data', c => { n += c.length; if (n > MAX_BODY) { bad(new Error('too large')); req.destroy(); } else chunks.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { bad(e); } }); req.on('error', bad); });
  const readRaw = (req, max) => new Promise((ok, bad) => { const chunks = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { bad(new Error('too large')); req.destroy(); } else chunks.push(c); }); req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', bad); });
  const mine = () => { const cur = readJson(liveFile(o.out), null); return !!cur && cur.key === key; };
  const quit = code => { try { if (live && mine()) fs.rmSync(liveFile(o.out), { force: true }); } catch {} process.exit(code); };   // never remove another board's file
  const nowDir = () => { const d = path.join(o.out, 'now'); fs.mkdirSync(d, { recursive: true }); ensureIgnore(o.out); return d; };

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
        const sfs = req.headers['sec-fetch-site'];   // a page on another site can still fire a blind GET: it must not count as a connected browser or reach the API
        if (sfs && sfs !== 'same-origin' && sfs !== 'none' && p.startsWith('/api/')) return send(res, 403, { ok: false, error: 'forbidden origin' });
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
      lastTouch = Date.now();

      if (m === 'GET' && (p === '/' || p === '/index.html')) { const b = fs.readFileSync(APP); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(setCookie ? { 'set-cookie': setCookie } : {}) }); return res.end(b); }
      if (m === 'GET' && p === '/api/session') return send(res, 200, session(local));
      if (m === 'GET' && p === '/api/drafts') return send(res, 200, listDrafts());
      if (m === 'POST' && p === '/api/state') { const b = await readBody(req); if (okId(b.current)) { writeAtomic(STATE, JSON.stringify({ current: b.current })); if (b.seeded) seedUsed = true;   // a long-lived board must not re-seed a fresh draft on every reload
          if (live) { shown = b.current; const c = tabId(b.c); if (c) { const v = views.get(c) || { id: '', n: 0 }; v.id = b.current; views.set(c, v); } }
          if (!live && b.seeded && b.map && !mapSaved) { mapSaved = true; fs.mkdirSync(o.out, { recursive: true }); ensureIgnore(o.out); writeAtomic(mapFile, JSON.stringify({ draft: b.current })); const a = loadAtlas(o.out); a.maps = a.maps.filter(x => x.path !== ''); a.maps.unshift({ path: '', id: b.current, title: '', at: Date.now() }); saveAtlas(o.out, a); } }
        return send(res, 200, { ok: true }); }
      const dm = p.match(/^\/api\/drafts\/([a-z0-9]+)$/i);
      if (dm && okId(dm[1])) {
        const id = dm[1];
        if (m === 'GET') {
          while ((held.get(id) || 0) > Date.now()) await sleep(40);   // a hidden page is writing what the agent queued into it: wait for that
          if (!fs.existsSync(draftPath(id))) return send(res, 200, null);   // nothing saved yet is an answer, not an error (the page then makes it)
          const b = fs.readFileSync(draftPath(id)); res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); return res.end(b);
        }
        if (m === 'PUT' || m === 'POST') {
          const d = await readBody(req), bg = url.searchParams.get('bg') === '1', by = tabId(url.searchParams.get('c')), from = url.searchParams.get('rev'), now = draftRev(id); d.id = id;
          if (from !== null && !now.none && Number(from) !== now.rev && !(by && now.by === by)) {   // someone else saved it since (a tab is never behind its own saves: an answer it did not get does not count)
            if (url.searchParams.get('bye') !== '1') return send(res, 409, { ok: false, error: 'stale', rev: now.rev });
            const id2 = Date.now().toString(36) + crypto.randomBytes(2).toString('hex'); d.id = id2; d.rev = 0; d.title = String(d.title || '').slice(0, 70) + ' (2)'; saveDraft(id2, d, by);   // a closing tab cannot put the two together any more: its version is kept as a draft of its own
            return send(res, 200, { ok: true, copy: id2 });
          }
          const rev = saveDraft(id, d, by);
          if (bg) held.delete(id); else writeAtomic(STATE, JSON.stringify({ current: id }));   // a canvas updated in the background is not the one the user is on
          if (live) cast({ saved: id, cid: String(url.searchParams.get('c') || '').slice(0, 16) });   // other tabs showing this canvas follow
          return send(res, 200, { ok: true, rev });
        }
        if (m === 'DELETE') { trashDraft(id); return send(res, 200, { ok: true }); }
      }
      if (m === 'GET' && p === '/api/events') {   // the agent's updates stream to the open page
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write('retry: 2000\n\n'); clients.add(res);
        const c = tabId(url.searchParams.get('c')); if (c) { const v = views.get(c) || { id: '', n: 0 }; v.n++; views.set(c, v); }
        req.on('close', () => { clients.delete(res); const v = c && views.get(c); if (v && --v.n <= 0) views.delete(c); });
        return;
      }
      if (m === 'POST' && p === '/api/say') { const b = await readBody(req); const lines = (Array.isArray(b.lines) ? b.lines : []).map(x => String(x).slice(0, 500)).slice(0, 40);
        const msg = typeof b.msg === 'string' ? b.msg.replace(/\s+/g, ' ').trim().slice(0, 1000) : '';   // a line typed to the agent, or the Pause button: no drawing involved
        if (msg || b.stop === true) { const mp0 = live && okId(b.draftId) ? pathOfId(b.draftId) : null; inboxAdd(o.out, { ...(mp0 == null ? {} : { map: mp0 || 'home' }), ...(msg ? { msg } : {}), ...(b.stop === true ? { stop: true } : {}) }); if (ask && !ask.done) ask.replied = true; }
        if (lines.length) { const mp = live && okId(b.draftId) ? pathOfId(b.draftId) : null; inboxAdd(o.out, { title: String(b.title || '').slice(0, 80), ...(mp == null ? (live ? { sketch: true } : {}) : { map: mp || 'home' }), lines }); } return send(res, 200, { ok: true }); }
      if (live && m === 'GET' && p === '/api/maps') return send(res, 200, status());
      if (live && m === 'POST' && p === '/api/queue') {   // the page takes what the agent queued for the canvas it shows
        const b = await readBody(req), id = okId(b.id) ? b.id : '';
        if (b.bg && (b.done || !id || viewing(id))) { if (b.done) { held.delete(id); lent.delete(id); } return send(res, 200, { ok: true, ops: [] }); }   // a hidden page never takes what belongs to a canvas a tab shows: that tab takes it
        const ops = id ? A.queue[id] || [] : [];
        if (ops.length) { delete A.queue[id]; lent.set(id, { ops: [...((lent.get(id) || {}).ops || []), ...ops], until: Date.now() + 10000 }); keep(); if (b.bg) held.set(id, Date.now() + 8000); }
        return send(res, 200, { ok: true, ops });
      }
      if (live && m === 'POST' && p === '/api/sync') {   // text of the canvas on screen, so the agent can read it at any time
        const b = await readBody(req); if (!okId(b.id)) return send(res, 400, { ok: false });
        fs.writeFileSync(path.join(nowDir(), b.id + '.md'), String(b.markdown || '').split('sketch.png').join(b.id + '.png'));   // here the picture is named after the canvas
        const mp = mapOfId(b.id), title = String(b.title || '').slice(0, 80); if (mp && title && mp.title !== title) { mp.title = title; keep(); cast({ maps: 1 }); }
        return send(res, 200, { ok: true });
      }
      if (live && m === 'POST' && p === '/api/snapshot') { const b = await readBody(req), ok = snaps.get(b.token); if (ok) { snaps.delete(b.token); ok(b); } return send(res, 200, { ok: true }); }
      if (live && m === 'POST' && p === '/api/maps') {   // the user made (or opened) a deeper map from a node
        const b = await readBody(req), pth = normPath(b.path); if (!pth || /^home$/i.test(pth) || !okId(b.id)) return send(res, 400, { ok: false });
        const had = A.maps.find(x => x.path === pth); if (had) return send(res, 200, { ok: true, id: had.id, existed: true });
        A.maps.push({ path: pth, id: b.id, title: '', at: Date.now(), by: 'user' }); keep(); cast({ maps: 1 });
        inboxAdd(o.out, { map: pth, lines: [b.wanted ? `Opened "${pth}", which has no map yet. They want to see this part in detail: draw it with  --update <json>  and "map":"${pth}" (use "add")` : `Started a new sub-map "${pth}"${b.from ? ` from the node "${String(b.from).slice(0, 80)}"` : ''}. If they leave it nearly empty, they want you to fill it in: look with  --read "${pth}"  then add with  --update  and "map":"${pth}"`] });
        return send(res, 200, { ok: true, id: b.id });
      }
      if (live && m === 'POST' && p === '/api/maps/del') {
        const b = await readBody(req), mp = okId(b.id) ? mapOfId(b.id) : null; if (!mp || !mp.path) return send(res, 400, { ok: false });
        A.maps = A.maps.filter(x => x !== mp); if (A.queue[mp.id]) gone.set(mp.id, A.queue[mp.id]); delete A.queue[mp.id]; keep(); cast({ maps: 1 });
        inboxAdd(o.out, { map: mp.path, lines: [`Removed the sub-map "${mp.path}".`] });
        return send(res, 200, { ok: true });
      }
      if (live && m === 'POST' && p === '/api/maps/add') {   // undo of a removal
        const b = await readBody(req), pth = normPath(b.path); if (!pth || !okId(b.id) || A.maps.some(x => x.path === pth)) return send(res, 400, { ok: false });
        if (gone.has(b.id)) { A.queue[b.id] = gone.get(b.id); gone.delete(b.id); }   // what the agent drew for it and nobody had opened yet comes back too
        A.maps.push({ path: pth, id: b.id, title: String(b.title || '').slice(0, 80), at: Date.now(), by: b.by === 'agent' ? 'agent' : 'user' }); keep(); cast({ maps: 1 });
        inboxAdd(o.out, { map: pth, lines: [`Put the sub-map "${pth}" back (undid the removal).`] });
        return send(res, 200, { ok: true });
      }
      if (live && m === 'POST' && p === '/api/viz') {   // the user's switch on the board, or --viz
        const b = await readBody(req); A.viz = !!b.on; keep(); cast({ viz: A.viz }); if (A.viz) ensureHome();
        if (req.headers['x-dp-key'] !== key) inboxAdd(o.out, { lines: [A.viz ? 'Turned live visualization ON: keep the project map current again.' : 'Turned live visualization OFF: stop updating maps unless they ask.'] });
        return send(res, 200, { ok: true, viz: A.viz });
      }
      if (m === 'POST' && ['/api/push', '/api/ping', '/api/stop', '/api/ask', '/api/asked', '/api/read', '/api/submap', '/api/status'].includes(p)) {   // the agent's own CLI only
        if (!local || req.headers['x-dp-key'] !== key || !live) return send(res, 403, { ok: false, error: 'forbidden' });
        if (p === '/api/ping') return send(res, 200, { ok: true });
        if (p === '/api/stop') { send(res, 200, { ok: true }); setTimeout(() => quit(0), 200); return; }
        if (p === '/api/status') return send(res, 200, status());
        const b = await readBody(req);
        if (p === '/api/ask') {
          if (b.agent) agentName = String(b.agent).slice(0, 60);
          if (b.lang) lang = String(b.lang).slice(0, 8);
          const prev = pathOfId(agentCur) != null ? agentCur : (ask && ask.prev) || '';
          const id = place(b), prompt = String(b.prompt || '').slice(0, 2000);
          if (b.wait) { ask = { token: crypto.randomBytes(8).toString('hex'), prompt, id, done: false, dir: '', seen: Date.now(), prev }; idle = null; lastSay = ''; } else if (prompt) { lastSay = prompt; sayId = id; }
          cast({ open: id, prompt, asking: !!b.wait, agent: agentName, maps: 1 });
          if (!clients.size && b.open !== false) openBrowser(`http://127.0.0.1:${port}/`);
          return send(res, 200, { ok: true, token: b.wait ? ask.token : '', clients: clients.size, id });
        }
        if (p === '/api/asked') {
          if (!ask && idle && idle.token === b.token && !b.cancel) {   // the waiting command was only slow (the computer slept): its question is live again
            ask = idle; idle = null; agentCur = ask.id; if (lastSay === ask.prompt && sayId === ask.id) lastSay = '';
            cast({ prompt: ask.prompt, promptId: ask.id, asking: true });
          }
          if (!ask || ask.token !== b.token) return send(res, 200, { ok: true, gone: true });
          ask.seen = Date.now();
          if (ask.done) { const dir = ask.dir; endAsk(); return send(res, 200, { ok: true, done: true, dir }); }   // also when the command was about to give up
          if (b.cancel) { askToLine(); return send(res, 200, { ok: true }); }   // the agent stopped waiting: a later hand-over goes to the inbox
          if (ask.replied) { askToLine(); return send(res, 200, { ok: true, replied: true }); }   // answered in a line instead of a picture: the line is in the inbox
          return send(res, 200, { ok: true, done: false });
        }
        if (p === '/api/read') {
          let id = shown || agentCur;
          if (typeof b.map === 'string') { const mp = findMap(b.map); if (mp) id = mp.id; else if (okId(b.map) && fs.existsSync(draftPath(b.map))) id = b.map; else return send(res, 400, { ok: false, error: 'no such map', maps: A.maps.map(x => x.path || 'home') }); }
          if (!id) id = ensureHome().id;
          const meta = { path: pathOfId(id), title: (mapOfId(id) || {}).title || titleOf(id) }, f = path.join(nowDir(), id + '.md'), img = path.join(nowDir(), id + '.png');
          if (clients.size) {   // a browser is open: the tab showing the canvas pictures it; for any other canvas a hidden page first brings it up to date
            const token = crypto.randomBytes(6).toString('hex'), on = viewing(id);
            const got = await new Promise(ok => { snaps.set(token, ok); cast({ want: 'snapshot', id, token, viewed: on }); setTimeout(() => { if (snaps.delete(token)) ok(null); }, on ? 5000 : 9000); });
            if (got && typeof got.markdown === 'string' && !(got.empty && !on)) {
              let image = '';
              if (typeof got.png === 'string' && got.png.startsWith('data:image/png;base64,')) { fs.writeFileSync(img, Buffer.from(got.png.slice(22), 'base64')); image = img; }
              fs.writeFileSync(f, image ? got.markdown.split('sketch.png').join(path.basename(img)) : got.markdown);
              return send(res, 200, { ok: true, fresh: true, onScreen: on, ...meta, title: String(got.title || meta.title), brief: f, image });
            }
          }
          const q = A.queue[id] || [], pending = q.filter(x => !x.seed).length;
          if (fs.existsSync(f)) return send(res, 200, { ok: true, fresh: false, ...meta, brief: f, at: fs.statSync(f).mtimeMs, pending: q.length });
          return send(res, 200, { ok: true, fresh: false, unopened: true, ...meta, seeded: q.length - pending, pending });
        }
        if (p === '/api/submap') {
          const pth = normPath(b.path); if (!pth || /^home$/i.test(pth)) return send(res, 400, { ok: false, error: 'a map needs a name of its own, e.g. "Backend/Auth" ("home" is the home map)' });
          const had = A.maps.find(x => x.path === pth);
          if (had && !b.replace) return send(res, 409, { ok: false, error: 'exists' });
          if (had) {   // --replace: redraw it from the new seed
            if (!b.seed) return send(res, 400, { ok: false, error: '--replace needs the new --seed' });
            enqueue(had.id, { replace: b.seed }); keep(); cast({ queue: had.id, viewed: viewing(had.id) });
            return send(res, 200, { ok: true, replaced: true, id: had.id, path: pth, clients: clients.size, onScreen: viewing(had.id) });
          }
          ensureHome(); let par = null; for (let q = pth; !par;) { q = q.includes('/') ? q.slice(0, q.lastIndexOf('/')) : ''; par = A.maps.find(x => x.path === q) || null; }   // nearest map above it
          const want = String(b.from || '').trim().slice(0, 120), linked = onMap(par.id, (t, to) => to === pth), named = !linked && want ? onMap(par.id, t => t.toLowerCase() === want.toLowerCase()) : '';
          const id = newId(), node = (linked || named || want || lastSeg(pth)).slice(0, 120), how = linked ? 'linked' : named ? 'from' : 'added';   // the node that already links here comes first: never a second one
          A.maps.push({ path: pth, id, title: '', at: Date.now(), by: 'agent' });
          A.queue[id] = [{ seed: b.seed || lastSeg(pth), map: true }]; enqueue(par.id, { _link: { node, to: pth, name: lastSeg(pth) } }); keep();
          cast({ maps: 1 }); cast({ queue: par.id, made: pth, viewed: viewing(par.id) });
          return send(res, 200, { ok: true, id, path: pth, parent: par.path, node, how, clients: clients.size });
        }
        // /api/push: change a canvas that is (or will be) open
        let target = agentCur || (A.viz !== false ? ensureHome().id : shown || ensureHome().id);   // no page of the agent's own in play: a plain update is about the project map
        if (typeof b.map === 'string') {   // a map by path, or any page by its draft id
          const mp = findMap(b.map); if (mp) target = mp.id; else if (okId(b.map) && fs.existsSync(draftPath(b.map))) target = b.map;
          else return send(res, 400, { ok: false, error: 'no such map', maps: A.maps.map(x => x.path || 'home') });
        }
        const { say, map: _m, ...ops } = b;
        if (typeof say === 'string' && say.trim()) { lastSay = say.trim().slice(0, 500); sayId = ''; cast({ say: lastSay }); }
        if (Object.keys(ops).length) { enqueue(target, ops); keep(); cast({ queue: target, viewed: viewing(target) }); }
        const has = Object.keys(ops).length > 0, tp = has ? pathOfId(target) : null, sk = has && tp == null;
        return send(res, 200, { ok: true, clients: clients.size, onScreen: viewing(target), id: target, path: tp, sketch: sk, title: sk ? titleOf(target) : '' });
      }
      if (m === 'POST' && p.startsWith('/api/files/')) {   // where a dropped file lives; only for a browser on this computer
        if (!local) return send(res, 403, { ok: false, error: 'this computer only' });
        if (p === '/api/files/locate') { const b = await readBody(req); return send(res, 200, { ok: true, ...(locateFile(PROJ, b) || {}) }); }
        if (p === '/api/files/check') { const b = await readBody(req); return send(res, 200, { ok: true, files: (Array.isArray(b.paths) ? b.paths : []).slice(0, 24).map(x => checkPath(PROJ, x)) }); }
        if (p === '/api/files/put') {
          const buf = await readRaw(req, FILE_MAX), dir = path.join(o.out, 'files'); fs.mkdirSync(dir, { recursive: true }); ensureIgnore(o.out);
          const full = path.join(dir, Date.now().toString(36) + '-' + safeName(url.searchParams.get('name'))); fs.writeFileSync(full, buf);
          return send(res, 200, { ok: true, path: full });
        }
      }
      if (m === 'POST' && p === '/api/submit') {
        const body = await readBody(req);
        const dir = writeResult(o.out, body, live ? pathOfId(body.draftId) === '' : !!o.map);
        const answered = !!(live && ask && !ask.done && Date.now() - ask.seen < 8000);   // only while the command that asked is still there to take it
        send(res, 200, { ok: true, dir, answered });
        if (live) {
          if (answered) { ask.done = true; ask.dir = dir; ask.doneAt = Date.now(); ask.title = String(body.title || ''); lastSay = ''; }
          else {
            const over = (ask && !ask.done) || (sayId && body.draftId === sayId && idle);   // the picture answers a question nobody is waiting on any more
            if (ask && !ask.done) endAsk();
            if (over) { idle = null; lastSay = ''; sayId = ''; cast({ prompt: '', asking: false }); }
            resultToInbox(dir, body.draftId, body.title);
          }
          return;
        }
        if (mode === 'serve') { console.log(`\n[drawprompt] saved ${dir}`); return; }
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
    lanUrls = ips.map(ip => `http://${ip}:${port}/?k=${key}`);
    console.error('[drawprompt] other devices on this network can open the board with this secret link (anyone who has it can read and change the drafts while this runs):');
    for (const u of lanUrls) console.error(`[drawprompt]   ${u}`);
    if (!ips.length) console.error('[drawprompt]   (no network address found)');
  }
  if (live) {
    fs.mkdirSync(o.out, { recursive: true }); ensureIgnore(o.out);
    writeAtomic(liveFile(o.out), JSON.stringify({ port, pid: process.pid, key, lan: lanUrls }));
    process.on('SIGINT', () => quit(0)); process.on('SIGTERM', () => quit(0));
    setInterval(() => { for (const c of clients) c.write(': keep-alive\n\n'); }, 25000).unref?.();
    setInterval(() => { if (!clients.size && Date.now() - lastTouch > 8 * 3600e3) quit(0); }, 600e3).unref?.();   // nobody has looked or called for 8 hours
    let miss = 0; setInterval(() => { miss = mine() ? 0 : miss + 1; if (miss >= 2) process.exit(0); }, 10000).unref?.();   // .drawprompt was removed or another board took over: no command can reach this one any more
    setInterval(sweepAsk, 3000).unref?.();
    if (A.viz !== false) ensureHome(o.map, o.depth);
    if (!o.daemon) {   // kept in the foreground on purpose (harnesses that stop detached processes)
      place({ seed: o.seed, images: o.images.map(loadImage), map: !!o.map, mapDir: o.map, depth: o.depth, resume: o.resume }); lastSay = o.ask || o.say || ''; sayId = lastSay ? shown : '';
      console.log(`DRAWPROMPT_LIVE board open at ${url}\nKeep this process running. From another command:  --update <json> | --say "<text>" | --inbox | --read | --submap | --stop`);
    }
  } else console.error(mode === 'serve' ? '[drawprompt] serving; press Ctrl+C to stop. Results go to ' + o.out : '[drawprompt] waiting for the user to hand the sketch over…');
  if (o.open) openBrowser(url);
  if (mode === 'agent' && o.timeout > 0) setTimeout(() => {
    if (done) return;
    console.log(`DRAWPROMPT_TIMEOUT\nThe user has not handed the sketch over after ${o.timeout} min. Nothing is lost: drafts are auto-saved in ${DRAFTS}.\nAsk the user whether they are still drawing; rerun with --resume to reopen the same draft.`);
    process.exit(2);
  }, o.timeout * 60000).unref?.();
}
main().catch(e => { console.error('[drawprompt] ' + (e && e.stack || e)); process.exit(1); });
