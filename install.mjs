#!/usr/bin/env node
// Installs the DrawPrompt skill for every coding agent found on this machine.
// Zero dependencies. Node 18+.   node install.mjs --help
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'skills', 'drawprompt');
const H = os.homedir();
const XDG = process.env.XDG_CONFIG_HOME || path.join(H, '.config');

// name → [folder that proves the agent is installed, its user-level skills folder]
// Paths follow each tool's documentation at the time of writing; use --dir for anything else.
const AGENTS = {
  'claude-code': [path.join(H, '.claude'), path.join(H, '.claude', 'skills')],
  'codex': [path.join(H, '.codex'), path.join(H, '.codex', 'skills')],
  'opencode': [path.join(XDG, 'opencode'), path.join(XDG, 'opencode', 'skills')],
  'gemini-cli': [path.join(H, '.gemini'), path.join(H, '.gemini', 'skills')],
  'cursor': [path.join(H, '.cursor'), path.join(H, '.cursor', 'skills')],
  'copilot': [path.join(H, '.copilot'), path.join(H, '.copilot', 'skills')],
  'windsurf': [path.join(H, '.codeium', 'windsurf'), path.join(H, '.codeium', 'windsurf', 'skills')],
  'goose': [path.join(XDG, 'goose'), path.join(XDG, 'goose', 'skills')],
  'amp': [path.join(XDG, 'amp'), path.join(XDG, 'amp', 'skills')],
  // The cross-agent convention (read by Codex, OpenCode, Amp and others). Always installed.
  'agents': [null, path.join(H, '.agents', 'skills')],
};
const PROJECT = [path.join('.claude', 'skills'), path.join('.agents', 'skills')];

const HELP = `Install DrawPrompt as a skill.

  node install.mjs                 install for every agent detected + ~/.agents/skills
  node install.mjs --all           install for all known agents, detected or not
  node install.mjs --agent codex   only this agent (repeatable): ${Object.keys(AGENTS).join(', ')}
  node install.mjs --project       install into the current project (.claude/skills, .agents/skills)
  node install.mjs --dir <path>    install into <path>/drawprompt (any other agent's skills folder)
  node install.mjs --uninstall     remove it from the same places
  node install.mjs --snippet       print a paragraph for AGENTS.md / rules files (agents without skills)
  node install.mjs --dry-run       show what would happen`;

const args = process.argv.slice(2), has = f => args.includes(f);
const vals = f => args.flatMap((a, i) => a === f && args[i + 1] ? [args[i + 1]] : []);
if (has('--help') || has('-h')) { console.log(HELP); process.exit(0); }

const snippet = dir => `## DrawPrompt (sketch board)
When I say "let me draw it", "open the board", "画给你看", "打开画板", or when a layout, structure or large project is hard to put in words, run:
\`node "${path.join(dir, 'drawprompt', 'scripts', 'drawprompt.mjs')}" --agent "<your name>" --ask "<what to draw>"\`
It opens a local sketch board, waits until I hand the sketch over, then prints an image path and a text brief. Read the brief, open the image, restate what you understood, then act.
The board then stays open: keep a map of the project on it while you work (\`--live --map --seed <file>\`, \`--update <json>\`, \`--submap "A/B" --seed <file>\`), and check \`--inbox\` before each major step for what I stamped or added.
When I say "look at my sketch" / "看我的草图", run the same script with \`--latest\`. Full instructions: ${path.join(dir, 'drawprompt', 'SKILL.md')}`;

if (has('--snippet')) { console.log(snippet(AGENTS.agents[1])); process.exit(0); }
if (!fs.existsSync(path.join(SRC, 'SKILL.md'))) { console.error('Cannot find skills/drawprompt next to install.mjs'); process.exit(1); }

let targets = [];
if (has('--project')) targets.push(...PROJECT.map(p => ['project', path.resolve(p)]));
for (const d of vals('--dir')) targets.push(['custom', path.resolve(d)]);
const picked = vals('--agent');
for (const a of picked) { if (!AGENTS[a]) { console.error(`Unknown agent "${a}". Known: ${Object.keys(AGENTS).join(', ')}`); process.exit(1); } targets.push([a, AGENTS[a][1]]); }
if (!targets.length) for (const [name, [probe, dir]] of Object.entries(AGENTS)) if (has('--all') || !probe || fs.existsSync(probe)) targets.push([name, dir]);

const dry = has('--dry-run'), un = has('--uninstall');
let n = 0;
for (const [name, dir] of targets) {
  const dest = path.join(dir, 'drawprompt');
  try {
    if (un) {
      // only ever remove a folder that is really this skill
      if (!fs.existsSync(path.join(dest, 'scripts', 'drawprompt.mjs'))) { console.log(`  -  ${name.padEnd(12)} not installed`); continue; }
      if (!dry) fs.rmSync(dest, { recursive: true, force: true });
      console.log(`  ✓  ${name.padEnd(12)} removed ${dest}`);
    } else {
      if (!dry) { fs.mkdirSync(dir, { recursive: true }); fs.rmSync(dest, { recursive: true, force: true }); fs.cpSync(SRC, dest, { recursive: true }); }
      console.log(`  ✓  ${name.padEnd(12)} ${dest}`);
    }
    n++;
  } catch (e) { console.log(`  ✗  ${name.padEnd(12)} ${dest}  (${e.message})`); }
}
console.log(dry ? '\n(dry run, nothing changed)' : un ? `\nRemoved from ${n} place(s). Your drafts in ~/.drawprompt were not touched.` :
  `\nInstalled in ${n} place(s). Restart your agent, then say: "open the sketch board" / "打开画板".\nAgent without skills support? Run: node install.mjs --snippet  and paste the output into its AGENTS.md / rules file.`);
