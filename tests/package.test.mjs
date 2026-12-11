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
