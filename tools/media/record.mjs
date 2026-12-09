// Frame recorder: one screenshot per video frame, taken after every small step of the capture
// script (a few pixels of mouse travel, one typed letter). The result plays at a steady pace however
// slow the screenshots are. Identical consecutive frames are stored once.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function startRecording(page, dir, { fps = 30 } = {}) {
  mkdirSync(dir, { recursive: true });
  const frames = []; const marks = {}; const captions = []; let files = 0; let last = null;
  page.fps = fps;
  page.onFrame = async () => {
    const buf = await page.shot();
    if (last && buf.equals(last)) { frames.push(frames[frames.length - 1]); return; }
    last = buf; const name = String(files++).padStart(5, '0') + '.png'; writeFileSync(join(dir, name), buf); frames.push(name);
  };
  return {
    frames, marks,
    mark(name) { marks[name] = frames.length; },
    // caption shown from this frame on ('' clears it)
    say(text) { captions.push([frames.length, text]); },
    // a clean, well-compressed PNG of this moment
    async still(file) { await page.shot(file); },
    get t() { return frames.length / fps; },
    async stop() {
      page.onFrame = null;
      const man = { fps, width: Math.round(page.width * page.scale), height: Math.round(page.height * page.scale), frames, marks, captions };
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify(man)); return man;
    },
  };
}
