// The board program (skills/drawprompt/scripts/drawprompt.mjs), driven the way an agent and a browser drive it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BRIDGE, PNG_1PX, ROOT, freePort, req, rmrf, run, sandbox, start, stopBoard } from './helpers.mjs';

const boardPort = async p => Number((await p.waitFor(/board: http:\/\/127\.0\.0\.1:(\d+)/))[1]);

test('help, and a wrong option', async () => {
  const ok = await run([BRIDGE, '--help']);
  assert.equal(ok.code, 0); assert.match(ok.stdout, /Usage: node drawprompt\.mjs/);
  const bad = await run([BRIDGE, '--no-such-option']);
  assert.equal(bad.code, 1); assert.match(bad.stderr, /Unknown option/);
  const v = await run([BRIDGE, '--version']);
  assert.equal(v.code, 0); assert.match(v.stdout, new RegExp(`^DrawPrompt ${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version.replace(/\./g, '\\.')} `));
});

test('one-shot board: serves the page, guards the API, keeps drafts, hands the sketch over', async () => {
  const sb = sandbox('once'), want = await freePort();
  const p = start([BRIDGE, '--once', '--no-open', '--port', String(want), '--timeout', '2', '--agent', 'Test', '--ask', 'Draw the login page'], { cwd: sb.proj, env: sb.env });
  try {
    const port = await boardPort(p);

    const page = await req(port, 'GET', '/');
    assert.equal(page.status, 200);
    assert.match(page.headers['content-type'], /text\/html/);
    assert.equal(page.headers['x-content-type-options'], 'nosniff');
    assert.match(page.text, /<canvas/);

    const s = await req(port, 'GET', '/api/session');
    assert.equal(s.json.prompt, 'Draw the login page'); assert.equal(s.json.agent, 'Test');

    // another web site must not reach the board (DNS rebinding, cross-site posts, blind GETs)
    assert.equal((await req(port, 'GET', '/api/session', { headers: { host: `evil.example:${port}` } })).status, 403);
    assert.equal((await req(port, 'POST', '/api/state', { body: {}, headers: { origin: 'http://evil.example' } })).status, 403);
    assert.equal((await req(port, 'GET', '/api/drafts', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
    assert.equal((await req(port, 'POST', '/api/ping', { body: {} })).status, 403, 'agent-only routes need the key');

    // drafts: saved, listed, read back, never hard-deleted
    const draft = { title: 'Login', els: [{ id: 'a1', type: 'rect', x: 0, y: 0, w: 100, h: 60, text: 'Login form' }], updated: Date.now() };
    assert.equal((await req(port, 'PUT', '/api/drafts/abcd1234', { body: draft })).status, 200);
    assert.ok(fs.existsSync(path.join(sb.drafts, 'abcd1234.json')));
    const list = (await req(port, 'GET', '/api/drafts')).json;
    assert.equal(list[0].id, 'abcd1234'); assert.equal(list[0].n, 1); assert.equal(list[0].title, 'Login');
    assert.equal((await req(port, 'GET', '/api/drafts/abcd1234')).json.title, 'Login');
    assert.equal((await req(port, 'GET', '/api/drafts/..%2F..%2Fsecret')).status, 404);
    assert.equal((await req(port, 'PUT', '/api/drafts/a.b', { body: draft })).status, 404);
    assert.equal((await req(port, 'DELETE', '/api/drafts/abcd1234')).status, 200);
    assert.ok(!fs.existsSync(path.join(sb.drafts, 'abcd1234.json')));
    assert.ok(fs.readdirSync(path.join(sb.drafts, '.trash')).some(f => f.endsWith('-abcd1234.json')), 'a deleted draft goes to the trash');

    // the hand-over
    const sub = await req(port, 'POST', '/api/submit', { body: { title: 'Login page', markdown: '# Login page\n- email field\n- password field', png: PNG_1PX, scene: { id: 'abcd1234', els: draft.els }, draftId: 'abcd1234' } });
    assert.equal(sub.status, 200);
    const r = await p.done;
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^DRAWPROMPT_RESULT/);
    assert.match(r.stdout, /- password field/);
    const dir = sub.json.dir;
    assert.equal(fs.readFileSync(path.join(dir, 'sketch.md'), 'utf8'), '# Login page\n- email field\n- password field');
    assert.equal(fs.readFileSync(path.join(dir, 'sketch.png')).subarray(1, 4).toString(), 'PNG');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'scene.json'), 'utf8')).id, 'abcd1234');
    assert.match(fs.readFileSync(path.join(sb.out, '.gitignore'), 'utf8'), /^\*$/m, 'sketches stay out of git');

    const latest = await run([BRIDGE, '--latest'], { cwd: sb.proj, env: sb.env });
    assert.equal(latest.code, 0); assert.match(latest.stdout, /- email field/);
  } finally { p.kill(); rmrf(sb.root); }
});

test('home folder that cannot be written (a sandbox): drafts move into the project', async () => {
  const sb = sandbox('readonly'), want = await freePort();
  fs.writeFileSync(path.join(sb.root, 'blocker'), 'a file where a folder would have to be');
  const env = { ...sb.env, DRAWPROMPT_HOME: path.join(sb.root, 'blocker', 'home') };
  const p = start([BRIDGE, '--once', '--no-open', '--port', String(want), '--timeout', '2'], { cwd: sb.proj, env });
  try {
    const port = await boardPort(p);
    assert.equal((await req(port, 'PUT', '/api/drafts/abcd1234', { body: { title: 'x', els: [] } })).status, 200);
    assert.equal((await req(port, 'POST', '/api/state', { body: { current: 'abcd1234' } })).status, 200);
    assert.ok(fs.existsSync(path.join(sb.out, 'home', 'drafts', 'abcd1234.json')));
    assert.ok(fs.existsSync(path.join(sb.out, 'home', 'state.json')));
    assert.ok(fs.existsSync(path.join(sb.out, '.gitignore')));
    await req(port, 'POST', '/api/submit', { body: { title: 'x', markdown: 'x', scene: {} } });
    assert.equal((await p.done).code, 0);
  } finally { p.kill(); rmrf(sb.root); }
});

test('shared board: start, status, say, inbox, sub-map, stop', async () => {
  const sb = sandbox('live'), want = await freePort(), cli = (...a) => run([BRIDGE, ...a], { cwd: sb.proj, env: sb.env });
  try {
    const st = await cli('--live', '--no-open', '--port', String(want), '--agent', 'Test');
    assert.equal(st.code, 0, st.stderr); assert.match(st.stdout, /DRAWPROMPT_LIVE board started/);
    const info = JSON.parse(fs.readFileSync(path.join(sb.out, 'live.json'), 'utf8'));
    assert.ok(info.port && info.key && info.pid);
    assert.match((await cli('--status')).stdout, /DRAWPROMPT_STATUS running[\s\S]*home/);

    const s = (await req(info.port, 'GET', '/api/session')).json;
    assert.equal(s.daemon, true); assert.ok(s.open, 'there is always a home map');

    assert.match((await cli('--say', 'Working on the login page')).stdout, /DRAWPROMPT_UPDATED/);
    assert.equal((await req(info.port, 'POST', '/api/say', { body: { msg: 'Use dark colours', draftId: s.open } })).status, 200);
    const inbox = await cli('--inbox');
    assert.match(inbox.stdout, /message from the user[\s\S]*Use dark colours/);
    assert.match((await cli('--inbox')).stdout, /DRAWPROMPT_INBOX empty/, 'each message is delivered once');

    const sub = await cli('--submap', 'Backend/Auth', '--seed-text', 'Auth\n  login\n  logout');
    assert.equal(sub.code, 0, sub.stderr); assert.match(sub.stdout, /DRAWPROMPT_SUBMAP "Backend\/Auth"/);
    assert.match((await cli('--status')).stdout, /"Backend\/Auth"/);

    assert.equal((await req(info.port, 'POST', '/api/ping', { body: {}, headers: { 'x-dp-key': info.key } })).status, 200);
    assert.equal((await req(info.port, 'POST', '/api/ping', { body: {}, headers: { 'x-dp-key': 'wrong' } })).status, 403);

    assert.match((await cli('--stop')).stdout, /Board closed/);
    assert.ok(!fs.existsSync(path.join(sb.out, 'live.json')));
    assert.match((await cli('--status')).stdout, /not running/);
  } finally { await stopBoard(sb); rmrf(sb.root); }
});

test('--update takes JSON from stdin and reports a map that does not exist', async () => {
  const sb = sandbox('update'), want = await freePort(), cli = (a, input) => run([BRIDGE, ...a], { cwd: sb.proj, env: sb.env, input });
  try {
    assert.equal((await cli(['--live', '--no-open', '--port', String(want)])).code, 0);
    const ok = await cli(['--update', '-'], JSON.stringify({ say: 'Step 1 done', add: { under: 'project', mindmap: '[new] Login' } }));
    assert.equal(ok.code, 0, ok.stderr); assert.match(ok.stdout, /DRAWPROMPT_UPDATED queued/);
    const bad = await cli(['--update', '-'], JSON.stringify({ map: 'No/Such', say: 'x' }));
    assert.equal(bad.code, 1); assert.match(bad.stderr, /No such map/);
    const junk = await cli(['--update', '-'], 'not json');
    assert.equal(junk.code, 1); assert.match(junk.stderr, /needs JSON/);
  } finally { await stopBoard(sb); rmrf(sb.root); }
});

test('ask and wait: the agent gets the picture the user hands over, or the line they type', async () => {
  const sb = sandbox('ask'), want = await freePort();
  try {
    const p = start([BRIDGE, '--ask', 'Sketch the home page', '--no-open', '--port', String(want), '--agent', 'Test'], { cwd: sb.proj, env: sb.env });
    await p.waitFor(/waiting for the user/);
    const { port } = JSON.parse(fs.readFileSync(path.join(sb.out, 'live.json'), 'utf8'));
    const s = (await req(port, 'GET', '/api/session')).json;
    assert.equal(s.prompt, 'Sketch the home page'); assert.equal(s.asking, true);
    const sub = await req(port, 'POST', '/api/submit', { body: { draftId: s.open, title: 'Home', markdown: '# Home\n- header\n- three cards', png: PNG_1PX, scene: { id: s.open } } });
    assert.equal(sub.json.answered, true);
    const r = await p.done;
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^DRAWPROMPT_RESULT[\s\S]*- three cards[\s\S]*shared board \(stays open\)/);

    const q = start([BRIDGE, '--ask', 'Option A or B?', '--no-open'], { cwd: sb.proj, env: sb.env });
    await q.waitFor(/waiting for the user/);
    const s2 = (await req(port, 'GET', '/api/session')).json;
    assert.equal(s2.prompt, 'Option A or B?');
    await req(port, 'POST', '/api/say', { body: { msg: 'B, please', draftId: s2.open } });
    const r2 = await q.done;
    assert.equal(r2.code, 0, r2.stderr);
    assert.match(r2.stdout, /^DRAWPROMPT_REPLY[\s\S]*B, please/);
  } finally { await stopBoard(sb); rmrf(sb.root); }
});

test('two hand-overs with the same name in the same second: both are kept, each with its own words and picture', async () => {
  const sb = sandbox('twice'), port = await freePort();
  try {
    const r0 = await run([BRIDGE, '--live', '--no-open', '--port', String(port), '--lang', 'en'], { cwd: sb.proj, env: sb.env });
    assert.equal(r0.code, 0, r0.stderr);
    const hand = (markdown, png) => req(port, 'POST', '/api/submit', { body: { title: 'Login page', markdown, png, scene: { id: 'aaaa1111', els: [], notes: markdown }, draftId: 'aaaa1111' } });
    const all = [];
    for (let i = 0; i < 4; i++) all.push((await hand('version ' + i, i === 0 ? PNG_1PX : null)).json.dir);   // faster than the clock of the folder names
    assert.equal(new Set(all).size, 4, 'four folders: ' + all.map(d => path.basename(d)).join(', '));
    all.forEach((d, i) => {
      assert.equal(fs.readFileSync(path.join(d, 'sketch.md'), 'utf8'), 'version ' + i);
      assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'scene.json'), 'utf8')).notes, 'version ' + i);
      assert.equal(fs.existsSync(path.join(d, 'sketch.png')), i === 0, 'only the first had a picture');
    });
    const last = await run([BRIDGE, '--latest'], { cwd: sb.proj, env: sb.env });
    assert.match(last.stdout, /version 3/); assert.doesNotMatch(last.stdout, /^image:/m);
    assert.ok(last.stdout.includes('brief: ' + path.join(all[3], 'sketch.md')), 'the agent is pointed at the folder that never changes again, not at latest/: ' + last.stdout);
    const inbox = await run([BRIDGE, '--inbox'], { cwd: sb.proj, env: sb.env });
    for (const d of all) assert.ok(inbox.stdout.includes(d), 'the inbox names every hand-over');
  } finally { await stopBoard(sb); rmrf(sb.root); }
});
