#!/usr/bin/env node
// Installs the DrawPrompt skill. Zero dependencies, no network. Node 18+.   node install.mjs --help
//
// A skill is a folder with a SKILL.md in it. The cross-agent place for one is ~/.agents/skills (every project) or
// <project>/.agents/skills (one project); agents that only read a folder of their own get a copy there as well.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'skills', 'drawprompt');
const H = os.homedir();
const XDG = process.env.XDG_CONFIG_HOME || path.join(H, '.config');
const SHARED = path.join(H, '.agents', 'skills');

// name → [what proves the agent is installed (any one of these), its own user-level skills folder, reads the shared folder too?]
// An agent that reads the shared folder and would list a same-named skill twice gets no second copy.
// Paths follow each tool's documentation at the time of writing; use --dir for anything else.
const AGENTS = {
  'claude-code': [path.join(H, '.claude'), path.join(H, '.claude', 'skills')],
  'codex': [path.join(H, '.codex'), path.join(H, '.codex', 'skills'), true],
  'antigravity': [[path.join(H, '.gemini', 'antigravity'), path.join(H, '.gemini', 'config')], path.join(H, '.gemini', 'config', 'skills')],
  'opencode': [path.join(XDG, 'opencode'), path.join(XDG, 'opencode', 'skills')],
  'gemini-cli': [['settings.json', 'oauth_creds.json', 'google_accounts.json', 'skills'].map(f => path.join(H, '.gemini', f)), path.join(H, '.gemini', 'skills')],
  'cursor': [path.join(H, '.cursor'), path.join(H, '.cursor', 'skills')],
  'copilot': [path.join(H, '.copilot'), path.join(H, '.copilot', 'skills')],
  'windsurf': [path.join(H, '.codeium', 'windsurf'), path.join(H, '.codeium', 'windsurf', 'skills')],
  'goose': [path.join(XDG, 'goose'), path.join(XDG, 'goose', 'skills')],
  'amp': [path.join(XDG, 'amp'), path.join(XDG, 'amp', 'skills')],
  // The cross-agent convention (Codex, Antigravity, OpenCode, DeepSeek Harness and others read it). Always installed.
  'agents': [null, SHARED],
};

const HELP = `Install DrawPrompt as a skill.

  node install.mjs                 the shared folder ~/.agents/skills + every agent found that needs its own copy.
                                   If the home folder cannot be written (a sandbox): the current project instead
  node install.mjs --project       only the current project (.agents/skills; .claude/skills when Claude Code is used)
  node install.mjs --all           all known agents, found or not
  node install.mjs --agent codex   only this agent (repeatable): ${Object.keys(AGENTS).join(', ')}
  node install.mjs --dir <path>    into <path>/drawprompt (any other agent's skills folder)
  node install.mjs --uninstall     remove it from the same places
  node install.mjs --snippet       print a paragraph for AGENTS.md / rules files (agents without skills)
  node install.mjs --dry-run       show what would happen

Run it from your project folder (node path/to/drawprompt/install.mjs), not from inside the download.
Exit code 0 = installed somewhere, 1 = nothing installed.`;

const args = process.argv.slice(2), has = f => args.includes(f);
const vals = f => args.flatMap((a, i) => a === f && args[i + 1] ? [args[i + 1]] : []);
if (has('--help') || has('-h')) { console.log(HELP); process.exit(0); }

const snippet = dir => `## DrawPrompt (sketch board)
When I say "let me draw it", "open the board", "画给你看", "打开画板", or when a layout, structure or large project is hard to put in words, run:
\`node "${path.join(dir, 'drawprompt', 'scripts', 'drawprompt.mjs')}" --agent "<your name>" --ask "<what to draw>"\`
It opens a local sketch board, waits until I hand the sketch over, then prints an image path and a text brief. Read the brief, open the image, restate what you understood, then act.
The board then stays open: keep a map of the project on it while you work (\`--live --map --seed <file>\`, \`--update <json>\`, \`--submap "A/B" --seed <file>\`), and check \`--inbox\` before each major step for what I stamped or added.
When I say "look at my sketch" / "看我的草图", run the same script with \`--latest\`. Full instructions: ${path.join(dir, 'drawprompt', 'SKILL.md')}`;

if (has('--snippet')) { console.log(snippet(SHARED)); process.exit(0); }
if (!fs.existsSync(path.join(SRC, 'SKILL.md'))) { console.error('Cannot find skills/drawprompt next to install.mjs'); process.exit(1); }

const dry = has('--dry-run'), un = has('--uninstall');
const CWD = process.cwd(), relHere = path.relative(HERE, CWD), inDownload = !relHere.startsWith('..') && !path.isAbsolute(relHere);
const found = probe => [].concat(probe).some(p => fs.existsSync(p));
const isOurs = dest => fs.existsSync(path.join(dest, 'scripts', 'drawprompt.mjs'));   // only ever replace or remove a folder that is really this skill
const projectTargets = root => [['project', path.join(root, '.agents', 'skills')],
  ...(fs.existsSync(path.join(root, '.claude')) || fs.existsSync(path.join(H, '.claude')) ? [['project', path.join(root, '.claude', 'skills')]] : [])];
// a quick download (the --depth 1 clone AGENTS.md asks for, or an unpacked zip) can go after installing; a full clone is somebody's working copy, never suggest deleting that
const THROWAWAY = !fs.existsSync(path.join(HERE, '.git')) || fs.existsSync(path.join(HERE, '.git', 'shallow'));
const RUN_FROM_PROJECT = `Run it from your project folder instead:\n  node "${path.join(HERE, 'install.mjs')}" --project`;

function put(dir) {   // the new copy is complete before the old one goes away
  const dest = path.join(dir, 'drawprompt'), tmp = dest + '.new-' + process.pid, old = dest + '.old-' + process.pid;
  if (fs.existsSync(dest) && !isOurs(dest) && fs.readdirSync(dest).length) throw new Error('another folder with this name is already there');
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.cpSync(SRC, tmp, { recursive: true });
    if (!fs.existsSync(path.join(tmp, 'SKILL.md')) || !isOurs(tmp)) throw new Error('copy incomplete');
    let moved = false;
    try { if (fs.existsSync(dest)) { fs.renameSync(dest, old); moved = true; } fs.renameSync(tmp, dest); }
    catch { if (moved && !fs.existsSync(dest)) fs.renameSync(old, dest); fs.cpSync(SRC, dest, { recursive: true, force: true }); }   // a file in use: write over it in place
  } finally { for (const d of [tmp, old]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
}

let targets = [], explicit = false;
if (has('--project')) {
  if (inDownload && !un) { console.error('--project installs into the folder you run it from, and this is the download itself.\n' + RUN_FROM_PROJECT); process.exit(1); }
  targets.push(...projectTargets(CWD)); explicit = true;
}
for (const d of vals('--dir')) { targets.push(['custom', path.resolve(d)]); explicit = true; }
for (const a of vals('--agent')) { if (!AGENTS[a]) { console.error(`Unknown agent "${a}". Known: ${Object.keys(AGENTS).join(', ')}`); process.exit(1); } targets.push([a, AGENTS[a][1]]); explicit = true; }
const viaShared = [];   // agents that read the shared folder: no second copy, and an older one is cleared so the skill is not listed twice
if (!explicit) for (const [name, [probe, dir, shared]] of Object.entries(AGENTS)) {
  if (un) { targets.push([name, dir]); continue; }
  if (!(has('--all') || !probe || found(probe))) continue;
  if (shared && !has('--all')) viaShared.push([name, dir]); else targets.push([name, dir]);
}

const done = [];
const run = list => {
  for (const [name, dir] of list) {
    const dest = path.join(dir, 'drawprompt');
    try {
      if (un) {
        if (!isOurs(dest)) { if (explicit) console.log(`  -  ${name.padEnd(12)} not installed`); continue; }
        if (!dry) fs.rmSync(dest, { recursive: true, force: true });
        console.log(`  ✓  ${name.padEnd(12)} removed ${dest}`);
      } else {
        if (!dry) put(dir);
        console.log(`  ✓  ${name.padEnd(12)} ${dest}`);
      }
      done.push(dest);
    } catch (e) { console.log(`  ✗  ${name.padEnd(12)} ${dest}  (${e.code || e.message})`); }
  }
};
run(targets);

let fellBack = false;
if (!un && !explicit && !done.length && !dry) {   // a sandbox that keeps the home folder read-only: the project is the one place every agent can write and read
  if (inDownload) { console.error('\nNothing could be written to the home folder from here (a sandbox?).\n' + RUN_FROM_PROJECT); process.exit(1); }
  console.log('\nThe home folder cannot be written from here (a sandbox?). Installing into this project instead:');
  fellBack = true; run(projectTargets(CWD));
}
if (!un && done.includes(path.join(SHARED, 'drawprompt'))) for (const [name, dir] of viaShared) {
  const dest = path.join(dir, 'drawprompt');
  if (!isOurs(dest)) { console.log(`  -  ${name.padEnd(12)} reads the shared folder, no copy of its own needed`); continue; }
  try { if (!dry) fs.rmSync(dest, { recursive: true, force: true }); console.log(`  -  ${name.padEnd(12)} reads the shared folder; older copy removed from ${dest}`); }
  catch (e) { console.log(`  ✗  ${name.padEnd(12)} could not remove the older copy at ${dest} (${e.code || e.message})`); }
}

if (dry) { console.log('\n(dry run, nothing changed)'); process.exit(0); }
if (un) { console.log(`\nRemoved from ${done.length} place(s). Your drafts in ~/.drawprompt were not touched.`); process.exit(0); }
if (!done.length) { console.error('\nNothing was installed. Pick a folder you can write to:  node install.mjs --dir <skills folder>   or run it from your project with --project'); process.exit(1); }
console.log(`\nInstalled in ${done.length} place(s)${fellBack ? ' (this project only; for every project, run the same command in your own terminal)' : ''}.
Use it now: read ${path.join(done.find(d => d === path.join(SHARED, 'drawprompt')) || done[0], 'SKILL.md')} and follow it.
New chats find the skill by themselves; an agent that was already running may need a restart. Then say: "open the sketch board" / "打开画板".
Agent without skills support? Run: node install.mjs --snippet  and paste the output into its AGENTS.md / rules file.${done.some(d => d.startsWith(HERE + path.sep)) || !THROWAWAY ? '' : `\nThis download is not needed any more and can be deleted: ${HERE}`}`);
