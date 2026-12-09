#!/usr/bin/env node
// Checks that every language in the board has every text the English one has,
// with the same {0} placeholders and list lengths. Run: node tools/check-i18n.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const file = fileURLToPath(new URL('../skills/drawprompt/app/index.html', import.meta.url));
const s = fs.readFileSync(file, 'utf8'), a = s.indexOf('const I18N = {'), z = s.indexOf('// A language may be partial');
if (a < 0 || z < a) { console.error('Could not find the I18N block in ' + file); process.exit(1); }
const I18N = new Function(s.slice(a, z) + '; return I18N;')();
const paths = (o, p = '') => Object.keys(o).flatMap(k => o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? paths(o[k], p + k + '.') : [p + k]);
const get = (o, p) => p.split('.').reduce((x, k) => x == null ? x : x[k], o);
const holes = v => (String(v).match(/\{\d\}/g) || []).sort().join();
const base = paths(I18N.en); let bad = 0;
for (const k of Object.keys(I18N)) {
  const L = I18N[k], problems = [];
  for (const p of base) {
    if (p.startsWith('_')) continue; const e = get(I18N.en, p), v = get(L, p);
    if (v == null) problems.push('untranslated (falls back to English): ' + p);
    else if (Array.isArray(e) && v.length !== e.length) problems.push('list length differs: ' + p);
    else if (typeof e === 'string' && holes(e) !== holes(v)) problems.push('placeholders differ: ' + p);
  }
  console.log(`${k} (${L._label || '?'}): ${problems.length ? problems.length + ' problem(s)' : 'complete'}`);
  for (const p of problems) console.log('  - ' + p);
  bad += problems.length;
}
process.exit(bad ? 1 : 0);
