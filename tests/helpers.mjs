// Shared test helpers. Zero dependencies: node:test, node:assert and the standard library only.
// Every test works in a temporary folder of its own with a fake home folder, on a free port:
// nothing touches the real home, the real drafts, or a board the user has open.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SKILL = path.join(ROOT, 'skills', 'drawprompt');
export const BRIDGE = path.join(SKILL, 'scripts', 'drawprompt.mjs');
export const INSTALL = path.join(ROOT, 'install.mjs');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
export const NODE_MAJOR = Number(process.versions.node.split('.')[0]);

export function rmrf(p) { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {} }

// a throwaway world: <root>/home is the fake home, <root>/project the user's project
export function sandbox(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `dp-test-${name}-`));
  const home = path.join(root, 'home'), proj = path.join(root, 'project');
  fs.mkdirSync(home, { recursive: true }); fs.mkdirSync(proj, { recursive: true });
  fs.writeFileSync(path.join(proj, 'README.md'), '# A test project\n');
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, '.config'), DRAWPROMPT_HOME: path.join(home, '.drawprompt') };
  delete env.NODE_TEST_CONTEXT;   // the bridge is a program under test, not a test file
  return { root, home, proj, env, out: path.join(proj, '.drawprompt'), drafts: path.join(home, '.drawprompt', 'drafts') };
}

export function freePort() {
  return new Promise((ok, bad) => { const s = net.createServer(); s.unref(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
}

// start a program and keep reading what it prints
export function start(args, { cwd, env, input } = {}) {
  const proc = spawn(process.execPath, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let stdout = '', stderr = '';
  proc.stdout.on('data', d => (stdout += d)); proc.stderr.on('data', d => (stderr += d));
  if (input !== undefined) proc.stdin.end(input); else proc.stdin.end();
  const done = new Promise(ok => proc.on('close', code => ok({ code, stdout, stderr })));
  return {
    proc, done,
    get stdout() { return stdout; }, get stderr() { return stderr; },
    async waitFor(re, ms = 15000) {
      const t0 = Date.now();
      for (;;) {
        const m = (stdout + '\n' + stderr).match(re); if (m) return m;
        if (proc.exitCode !== null) throw new Error(`exited (${proc.exitCode}) before printing ${re}\n${stdout}\n${stderr}`);
        if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${re}\n${stdout}\n${stderr}`);
        await sleep(50);
      }
    },
    kill() { try { proc.kill(); } catch {} },
  };
}
export async function run(args, opts = {}) {
  const p = start(args, opts), t = setTimeout(() => p.kill(), opts.timeout || 60000);
  const r = await p.done; clearTimeout(t); return r;
}

// one HTTP request. node:http, not fetch: a test has to be able to send a wrong Host header
export function req(port, method, p, { body, headers = {} } = {}) {
  return new Promise((ok, bad) => {
    const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { host: `127.0.0.1:${port}`, ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...headers } }, res => {
      const chunks = []; res.on('data', c => chunks.push(c));
      res.on('end', () => { const text = Buffer.concat(chunks).toString('utf8'); let json = null; try { json = JSON.parse(text); } catch {} ok({ status: res.statusCode, headers: res.headers, text, json }); });
    });
    r.on('error', bad); r.setTimeout(15000, () => r.destroy(new Error('request timed out'))); if (data) r.write(data); r.end();
  });
}

// a board started by a test must never outlive it
export async function stopBoard(sb) {
  const live = path.join(sb.out, 'live.json');
  if (fs.existsSync(live)) await run([BRIDGE, '--stop'], { cwd: sb.proj, env: sb.env, timeout: 15000 });
  try { const { pid } = JSON.parse(fs.readFileSync(live, 'utf8')); if (pid) process.kill(pid); } catch {}
}

export function readTree(dir, base = dir, out = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) readTree(full, base, out); else out[path.relative(base, full).split(path.sep).join('/')] = fs.readFileSync(full);
  }
  return out;
}
export function sameTree(a, b) {
  const A = readTree(a), B = readTree(b), names = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort();
  return names.filter(n => !A[n] || !B[n] || !A[n].equals(B[n]));
}
