// The installer (install.mjs), run against a fake home folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { INSTALL, ROOT, SKILL, rmrf, run, sameTree, sandbox } from './helpers.mjs';

const inst = (sb, args = [], extra = {}) => run([INSTALL, ...args], { cwd: sb.proj, env: { ...sb.env, ...extra } });

test('default install: the shared folder plus the agents that need a copy of their own', async () => {
  const sb = sandbox('install');
  try {
    fs.mkdirSync(path.join(sb.home, '.claude'), { recursive: true });   // Claude Code is installed
    fs.mkdirSync(path.join(sb.home, '.codex'), { recursive: true });    // Codex too (it reads the shared folder)
    const r = await inst(sb);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    const shared = path.join(sb.home, '.agents', 'skills', 'drawprompt'), claude = path.join(sb.home, '.claude', 'skills', 'drawprompt');
    assert.deepEqual(sameTree(shared, SKILL), [], 'the shared copy is exactly the skill');
    assert.deepEqual(sameTree(claude, SKILL), [], 'Claude Code gets its own copy');
    assert.ok(!fs.existsSync(path.join(sb.home, '.codex', 'skills', 'drawprompt')), 'Codex reads the shared folder: no second copy');
    assert.match(r.stdout, /Installed in 2 place\(s\)/);

    // again: a clean replace, and an older Codex copy is cleared so the skill is not listed twice
    fs.writeFileSync(path.join(shared, 'stale.txt'), 'left over from an old version');
    fs.mkdirSync(path.join(sb.home, '.codex', 'skills', 'drawprompt', 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(sb.home, '.codex', 'skills', 'drawprompt', 'scripts', 'drawprompt.mjs'), '// old');
    const again = await inst(sb);
    assert.equal(again.code, 0);
    assert.ok(!fs.existsSync(path.join(shared, 'stale.txt')));
    assert.ok(!fs.existsSync(path.join(sb.home, '.codex', 'skills', 'drawprompt')));
    assert.match(again.stdout, /older copy removed/);

    // uninstall removes the skill and keeps the user's drafts
    fs.mkdirSync(path.join(sb.home, '.drawprompt', 'drafts'), { recursive: true });
    fs.writeFileSync(path.join(sb.home, '.drawprompt', 'drafts', 'keep.json'), '{}');
    const un = await inst(sb, ['--uninstall']);
    assert.equal(un.code, 0);
    assert.ok(!fs.existsSync(shared) && !fs.existsSync(claude));
    assert.ok(fs.existsSync(path.join(sb.home, '.drawprompt', 'drafts', 'keep.json')), 'drafts are never removed');
  } finally { rmrf(sb.root); }
});

test('home folder that cannot be written (a sandbox): installs into the project', async () => {
  const sb = sandbox('install-ro');
  try {
    const blocked = path.join(sb.root, 'blocker');
    fs.writeFileSync(blocked, 'a file where the home folder would be');
    const r = await inst(sb, [], { HOME: blocked, USERPROFILE: blocked, XDG_CONFIG_HOME: path.join(blocked, '.config') });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Installing into this project instead/);
    assert.deepEqual(sameTree(path.join(sb.proj, '.agents', 'skills', 'drawprompt'), SKILL), []);
  } finally { rmrf(sb.root); }
});

test('the other choices: --dir, --dry-run, --snippet, and what it refuses', async () => {
  const sb = sandbox('install-opts');
  try {
    const dry = await inst(sb, ['--dry-run']);
    assert.equal(dry.code, 0); assert.match(dry.stdout, /dry run, nothing changed/);
    assert.ok(!fs.existsSync(path.join(sb.home, '.agents')));

    const dir = path.join(sb.root, 'some-agent', 'skills');
    const d = await inst(sb, ['--dir', dir]);
    assert.equal(d.code, 0); assert.deepEqual(sameTree(path.join(dir, 'drawprompt'), SKILL), []);

    const foreign = path.join(sb.root, 'other', 'drawprompt');   // somebody else's folder with the same name is never replaced
    fs.mkdirSync(foreign, { recursive: true }); fs.writeFileSync(path.join(foreign, 'mine.txt'), 'not yours');
    const f = await inst(sb, ['--dir', path.dirname(foreign)]);
    assert.equal(f.code, 1); assert.match(f.stdout, /✗/);
    assert.equal(fs.readFileSync(path.join(foreign, 'mine.txt'), 'utf8'), 'not yours');

    const inside = await run([INSTALL, '--project'], { cwd: ROOT, env: sb.env });   // from inside the download itself
    assert.equal(inside.code, 1); assert.match(inside.stderr, /this is the download itself/);
    assert.ok(!fs.existsSync(path.join(ROOT, '.agents')));

    const unknown = await inst(sb, ['--agent', 'no-such-agent']);
    assert.equal(unknown.code, 1); assert.match(unknown.stderr, /Unknown agent/);
    const snip = await inst(sb, ['--snippet']);
    assert.equal(snip.code, 0); assert.match(snip.stdout, /## DrawPrompt \(sketch board\)/);
    assert.equal((await inst(sb, ['--help'])).code, 0);
  } finally { rmrf(sb.root); }
});
