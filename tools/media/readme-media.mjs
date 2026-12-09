// Turns the footage recorded by scenes.mjs into the pictures the READMEs use.
//   node tools/media/readme-media.mjs <footage-dir> [docs/media]
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { clip, makeGif, smallPng } from './gif.mjs';

const SRC = resolve(process.argv[2] || 'media-out'), OUT = resolve(process.argv[3] || 'docs/media');
mkdirSync(OUT, { recursive: true });
for (const lang of ['en', 'zh']) {
  if (!existsSync(join(SRC, lang))) continue;
  const sfx = lang === 'en' ? '' : '.' + lang;
  const man = (s) => JSON.parse(readFileSync(join(SRC, lang, s, 'manifest.json'), 'utf8'));
  const gif = (name, parts) => { const f = join(OUT, name + sfx + '.gif'); writeFileSync(f, makeGif(parts.flat())); console.log(`${name + sfx}.gif  ${(statSync(f).size / 1048576).toFixed(2)} MB`); };
  const d = join(SRC, lang, 'draw'), r = join(SRC, lang, 'reply'), md = man('draw'), mr = man('reply');
  // hero: draw a map, boxes and an arrow, circle something, look at what the agent reads, hand it over
  gif('hero', [clip(d, md, 0, 'drawn', { speed: 2, gifFps: 12, endHold: 0.8 }), clip(d, md, 'drawn', null, { speed: 1.5, gifFps: 12, endHold: 2.5 })]);
  // the agent drew a map; stamp it, leave a note, tick an option
  gif('stamp', [clip(r, mr, 'toured', 'picked', { speed: 1.7, gifFps: 12, endHold: 2.5 })]);
  for (const s of ['draw', 'brief', 'reads', 'tour', 'changed', 'sent', 'replied']) {
    const f = join(SRC, lang, 'stills', s + '.png'); if (!existsSync(f)) continue;
    const o = join(OUT, s + sfx + '.png'); writeFileSync(o, smallPng(f)); console.log(`${s + sfx}.png  ${(statSync(o).size / 1024).toFixed(0)} KB`);
  }
}
