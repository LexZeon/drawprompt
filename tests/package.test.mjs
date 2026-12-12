// What ships: the page compiles, every language is complete, the version is the same everywhere,
// the skill's front matter is valid, and the skill folder carries no machine-specific paths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { ROOT, SKILL, readTree, run } from './helpers.mjs';

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('the board page: its script compiles', () => {
  const html = read('skills/drawprompt/app/index.html');
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(scripts.length >= 1);
  for (const code of scripts) assert.doesNotThrow(() => new vm.Script(code, { filename: 'index.html' }));
});

test('every language has every text', async () => {
  const r = await run([path.join(ROOT, 'tools', 'check-i18n.mjs')]);
  assert.equal(r.code, 0, r.stdout);
  for (const lang of ['zh', 'en', 'ja', 'ko', 'es']) assert.match(r.stdout, new RegExp(`^${lang} .*complete$`, 'm'));
});

test('one version everywhere', () => {
  const v = JSON.parse(read('package.json')).version;
  assert.match(v, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('.claude-plugin/plugin.json')).version, v, '.claude-plugin/plugin.json');
  assert.match(read('skills/drawprompt/SKILL.md'), new RegExp(`^  version: "${v.replace(/\./g, '\\.')}"$`, 'm'), 'SKILL.md metadata');
  if (fs.existsSync(path.join(ROOT, 'CHANGELOG.md'))) assert.match(read('CHANGELOG.md'), new RegExp(`^## \\[?${v.replace(/\./g, '\\.')}\\]?`, 'm'), 'CHANGELOG.md has a section for this version');
});

test('release notes come out of CHANGELOG.md for this version', async () => {
  const v = JSON.parse(read('package.json')).version, r = await run([path.join(ROOT, 'tools', 'release-notes.mjs'), 'v' + v]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^### /m); assert.doesNotMatch(r.stdout, /^## /m, 'only this version');
  assert.equal((await run([path.join(ROOT, 'tools', 'release-notes.mjs'), '9.9.9'])).code, 1);
});

test('SKILL.md front matter follows the Agent Skills format', () => {
  const md = read('skills/drawprompt/SKILL.md'), fm = md.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(fm, 'front matter at the top');
  const name = fm[1].match(/^name: (.+)$/m), desc = fm[1].match(/^description: (.+)$/m);
  assert.equal(name && name[1], 'drawprompt');
  assert.ok(desc && desc[1].length > 50 && desc[1].length <= 1024, 'a description of at most 1024 characters');
});

test('an install downloads little: pictures and video stay off the main branch', t => {
  let files;
  try { files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean); }
  catch { return t.skip('not a git checkout'); }
  const size = f => { try { return fs.statSync(path.join(ROOT, f)).size; } catch { return 0; } };
  const total = files.reduce((s, f) => s + size(f), 0), big = files.filter(f => /\.(png|gif|jpe?g|webp|mp4|mov|webm)$/i.test(f) && size(f) > 100 * 1024);
  assert.deepEqual(big, [], 'pictures and video over 100 KB belong on the media branch');
  assert.ok(total < 1.5 * 1024 * 1024, `the main branch is ${(total / 1048576).toFixed(2)} MB`);
  const broken = ['README.md', 'README.zh-CN.md'].flatMap(r => [...read(r).matchAll(/[("](?:\.\/)?(docs\/[^)"\s]+\.(?:png|gif|jpe?g|mp4))/g)].map(m => r + ': ' + m[1])).filter(x => !fs.existsSync(path.join(ROOT, x.split(': ')[1])) || !files.includes(x.split(': ')[1]));
  assert.deepEqual(broken, [], 'README pictures that are not on this branch must link to the media branch');
});

test('the skill folder carries no machine-specific paths and no stray files', () => {
  const files = readTree(SKILL);
  assert.deepEqual(Object.keys(files).sort(), ['SKILL.md', 'app/index.html', 'scripts/drawprompt.mjs']);
  for (const [name, buf] of Object.entries(files)) {
    const s = buf.toString('utf8');
    assert.doesNotMatch(s, /[A-Z]:\\Users\\(?!you\b|<)[A-Za-z0-9._-]+\\/, name + ': a Windows user folder');
    assert.doesNotMatch(s, /\/(Users|home)\/(?!you\b|user\b|<)[a-z][a-z0-9._-]+\//, name + ': a macOS / Linux user folder');
  }
});

test('two versions of one canvas are put together: nothing either side added or wrote is lost, nothing deleted comes back', () => {
  const html = fs.readFileSync(path.join(SKILL, 'app', 'index.html'), 'utf8'), i = html.indexOf('const SOFT = new Set('), j = html.indexOf('const ancestor = ', i);
  assert.ok(i > 0 && j > i);
  const merge3 = new Function(html.slice(i, j) + '\nreturn merge3;')();
  let seed = 7; const rnd = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const copy = x => JSON.parse(JSON.stringify(x)), words = e => e.text;
  for (let round = 0; round < (Number(process.env.ROUNDS) || 3000); round++) {
    const base = { els: [{ id: 'r', type: 'node', text: 'root', parent: null, x: 0, y: 0 }], notes: 'line 1' };
    for (let k = 0; k < 2 + rnd(6); k++) base.els.push({ id: 'b' + k, type: 'node', text: 'b' + k, parent: base.els[rnd(base.els.length)].id, x: rnd(99), y: rnd(99) });
    if (rnd(2)) base.els.push({ id: 'line', type: 'arrow', from: 'r', to: base.els[base.els.length - 1].id, label: '' });
    const side = name => {
      const d = copy(base), log = { added: new Set(), gone: new Set(), wrote: new Map() };
      for (let k = 0; k < rnd(5); k++) {
        const nodes = d.els.filter(e => e.type === 'node'), n = nodes[rnd(nodes.length)], op = rnd(4);
        if (op === 0) { const id = name + round + '_' + k; d.els.splice(d.els.indexOf(n) + 1, 0, { id, type: 'node', text: id, parent: n.id, x: 1, y: 1 }); log.added.add(id); }
        else if (op === 1) { n.text = name + ' wrote ' + k; log.wrote.set(n.id, n.text); }
        else if (op === 2 && n.id !== 'r') { const out = new Set([n.id]); for (let more = true; more;) { more = false; for (const e of d.els) if (!out.has(e.id) && (out.has(e.parent) || out.has(e.from) || out.has(e.to))) { out.add(e.id); more = true; } } d.els = d.els.filter(e => !out.has(e.id)); for (const id of out) { log.gone.add(id); log.added.delete(id); log.wrote.delete(id); } }
        else for (const e of d.els) { e.x = rnd(500); e.y = rnd(500); }   // laid out again
      }
      if (!rnd(3)) d.notes += '\n' + name + ' note ' + round;
      return { d, log };
    };
    const A = side('A'), B = side('B'), was = [copy(A.d), copy(B.d)], m = merge3(base, A.d, B.d), got = new Map(m.els.map(e => [e.id, e])), tell = () => JSON.stringify({ base, mine: A.d, theirs: B.d, out: m }, null, 1);
    assert.deepEqual([A.d, B.d], was, 'the versions themselves are left alone');
    assert.equal(got.size, m.els.length, 'no element twice\n' + tell());
    for (const e of m.els) for (const id of [e.parent, e.from, e.to]) assert.ok(!id || got.has(id), 'nothing hangs on something that is gone\n' + tell());
    for (const [me, other] of [[A, B], [B, A]]) {
      for (const id of me.log.added) assert.ok(got.has(id), 'added on one side: there\n' + tell());
      for (const [id, text] of me.log.wrote) if (!other.log.wrote.has(id)) assert.equal(got.get(id)?.text, text, 'written on one side: there\n' + tell());
      for (const l of me.d.notes.split('\n')) assert.ok(m.notes.split('\n').includes(l), 'every line of the notes');
      for (const id of me.log.gone) {
        const needed = [...got.values()].some(e => e.parent === id || e.from === id || e.to === id);
        if (got.has(id) && !me.log.added.has(id)) assert.ok(other.log.wrote.has(id) || needed, 'deleted on one side and only moved on the other: gone\n' + tell());
      }
    }
    const both = [...A.log.wrote.keys()].filter(id => B.log.wrote.has(id) && A.log.wrote.get(id) !== B.log.wrote.get(id));
    assert.equal(m.clash, both.length > 0, 'the same words changed on both sides is told\n' + tell());
    assert.deepEqual(merge3(base, A.d, copy(base)).els, A.d.els, 'only one side changed: exactly that side');
    assert.deepEqual(merge3(base, copy(base), B.d).els, B.d.els, 'only the other side changed: exactly the other side');
  }
  const typed = merge3({ els: [{ id: 'a', text: 'log' }], notes: '' }, { els: [{ id: 'a', text: 'login' }], notes: '' }, { els: [{ id: 'a', text: 'login page' }], notes: '' });
  assert.equal(typed.els[0].text, 'login page'); assert.equal(typed.clash, false, 'the same words typed further are no conflict');
  const apart = merge3(null, { els: [{ id: 'a', text: 'x' }], notes: 'mine' }, { els: [{ id: 'b', text: 'y' }], notes: 'theirs' });
  assert.deepEqual(apart.els.map(words).sort(), ['x', 'y'], 'no common version known: everything of both'); assert.equal(apart.notes, 'mine\ntheirs');
});
