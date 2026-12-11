#!/usr/bin/env node
// Prints one version's section of CHANGELOG.md, for the GitHub release.   node tools/release-notes.mjs 0.3.0
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const v = String(process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+/.test(v)) { console.error('usage: node tools/release-notes.mjs <version>'); process.exit(1); }
const md = fs.readFileSync(fileURLToPath(new URL('../CHANGELOG.md', import.meta.url)), 'utf8');
const lines = md.split('\n'), head = new RegExp(`^## \\[?${v.replace(/\./g, '\\.')}\\]?(\\s|$)`);
const a = lines.findIndex(l => head.test(l));
if (a < 0) { console.error(`CHANGELOG.md has no section for ${v}`); process.exit(1); }
let z = lines.findIndex((l, i) => i > a && (/^## /.test(l) || /^\[[^\]]+\]: /.test(l)));
if (z < 0) z = lines.length;
const body = lines.slice(a + 1, z).join('\n').trim();
if (!body) { console.error(`The section for ${v} is empty`); process.exit(1); }
console.log(body + '\n\n---\nInstall or update: send your agent *"Please install DrawPrompt from https://github.com/LexZeon/drawprompt by following the repository\'s AGENTS.md."* Your drafts are kept.');
