# Media scripts

These make the pictures in the READMEs and the promo video in `docs/media/promo/`. The skill itself does not use them.

Everything is recorded from the real board: a headless Edge or Chrome is driven with real mouse and keyboard events, one screenshot per step. Nothing is installed. You need Node 22 or newer and Edge or Chrome (set `BROWSER_BIN` if it is not found).

```bash
node tools/media/scenes.mjs footage en        # record the three scenes (about 1.5 GB of frames, a few minutes)
node tools/media/scenes.mjs footage zh
node tools/media/readme-media.mjs footage docs/media
node tools/media/basics.mjs footage docs/media en   # the beginner step pictures (then again with zh)
node tools/media/promo.mjs footage docs/media/promo
```

Delete the `footage` folder afterwards; it is not meant to be committed.

**Where the results go.** The pictures and the video are not on the `main` branch: everyone who installs DrawPrompt downloads `main`, and they would make that download 13 MB instead of a few hundred kilobytes. They live on the `media` branch, and the READMEs link to them there (`https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/...`). On `main`, `docs/media/` is ignored, so the scripts can keep writing into it. To publish new pictures:

```bash
git worktree add ../drawprompt-media media     # once
cp -r docs/media ../drawprompt-media/docs/      # or only the files that changed
git -C ../drawprompt-media add docs/media && git -C ../drawprompt-media commit -m "New pictures"
git push origin media
```

A new picture needs its link in both READMEs. `npm test` checks that `main` stays small.

| File | What it does |
| --- | --- |
| `cdp.mjs` | Starts the browser and sends clicks, drags and keys through its debugging port |
| `board.mjs` | Starts a throwaway board (own drafts folder, own project folder) and finds things on the canvas |
| `record.mjs` | Takes one screenshot per step and keeps the list of frames, captions and marks |
| `scenes.mjs` | The three scenes: you draw, the agent draws and you stamp, a template |
| `maps.mjs` | The live project map: starts a shared board, draws three maps through the normal commands, clicks into them and back. `node tools/media/maps.mjs docs/media en` (then `zh`) |
| `basics.mjs` | The beginner steps, recorded from `index.html` opened straight from disk, the way a first-time visitor opens it |
| `gif.mjs` | Writes the GIFs and the small 255-colour PNGs |
| `compose.mjs`, `mp4.mjs` | Lays frames, captions and text cards on a canvas, encodes H.264 in the browser, writes the MP4 |
| `promo.mjs` | The video's timeline, subtitles and thumbnail |
| `verify.mjs`, `gifcheck.mjs`, `sps.mjs` | Open a finished MP4 or GIF in the browser's own decoder and save frames to look at |

Things to know:

- While recording, the demo project lives in a neutral folder (`C:/Users/Public/drawprompt-demo` on Windows), because the hand-over screen shows where the result was saved. It is removed when the scene ends.
- The recordings play faster than they were made, and the mouse pointer is drawn by the capture script (a headless browser has none).
- The video has no audio track.
