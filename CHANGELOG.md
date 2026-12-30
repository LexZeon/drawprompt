# Changelog

What changed in each version, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

**Updating:** send your agent the install sentence again, or run the same two lines again (`git clone --depth 1 …` and `node drawprompt/install.mjs`). The installer replaces the old copy; your drafts and maps in `~/.drawprompt` and in each project's `.drawprompt` are kept.

## [0.3.0] - 2026-12-10

The first release published on GitHub. Versions 0.1 to 0.2.1 below were development milestones and were not released on their own.

### Added
- Drop files, folders and pictures on the board. A file becomes a card; dropped on a block it hangs there and moves with it. The board finds the file in the project so the agent gets its real address; a small file from elsewhere is copied to `.drawprompt/files`, a big one (over 20 MB) asks for its path. Pasted or dragged paths become file cards too.
- Lines can start and end on anything: files, pictures, text, freehand strokes. Every connection is written into the text the agent reads.
- The board opens in the agent app's own browser pane when it has one (Claude, Codex, Antigravity), so it sits beside the chat.
- A box drawn empty with one text typed inside it is named by that text in the agent's brief.
- Automated tests (`npm test`, no dependencies): the board program, the installer, what ships, and the board in a real headless Chrome or Edge. GitHub runs them on Windows, macOS and Linux with Node 18 and 24 on every push.
- Dark mode. It follows the system; the half-moon button next to the language switch cycles system → dark → light and remembers the choice. Pictures keep their colours, and the picture the agent receives is always the light one.
- Screen readers: every icon button, the board and the text box have a name in the board's language, and messages at the bottom are read out. Tab moves between the buttons (it used to be swallowed) and Enter or Space presses the focused one; keyboard users see a focus ring. When the system asks for less motion, the board does not animate.
- `drawprompt.mjs --version` prints the version and where this copy is installed.
- `CHANGELOG.md`, `SECURITY.md`, `CONTRIBUTING.md`, issue templates, and a release workflow that publishes a release from this file when a version tag is pushed.
- Structures mix: a tree can hold a mind-map branch and a mind map a tree branch, at any depth. Select a node and press **As tree** / **As mind map** to change only the branch under it. Agents write `[tree]` or `[mindmap]` before a line in a seed, or send `"layout": {"Node": "tree"}` in an update. The text the agent reads, and the typed outline, say where a branch grows another way.
- `--read` pictures any map, not only the one on screen, and its reply says the picture is light whatever the theme, and that it can be sent to a user who follows from a phone.
- **Tidy up** (the red button at the bottom right, `Shift+T`): lays the whole canvas out by what belongs together, not by where things happen to be. Flows run in the order of their arrows and no arrow runs through a box, trees and mind maps get room, nothing lies on anything else. What was placed on purpose stays as it is: things inside a box, captions, a time line, pen marks on a node, a box drawn around a branch. One undo brings the old layout back. Agents can ask for it with `"tidy": true` in an update.
- A zoom menu: click the percentage to see every way to zoom with its shortcut. Plain `+` `-` `0` work now, holding the buttons keeps zooming, and dragging with the right mouse button moves the canvas.
- The agent's card has a close button at its top left. Closed, it leaves a small button with a dot when there is news; it opens again by itself only when the agent waits for an answer.
- Addresses `#map/<path>` and `#d/<id>` open that canvas, also when typed into the address bar of a page that is already open. `--submap` and `--read` print each map's address.
- `--update` takes `"remove": [...]` (nodes with their branches) and `"replace": "<seed>"` (redraws the canvas; undoable when it is on screen); `--submap ... --replace` redraws a sub-map that exists.

### Changed
- A mouse wheel zooms at the pointer; two fingers on a touchpad still move the canvas. The zoom menu switches the wheel back to moving.
- The agent's card is about half as high: two lines, with the rest on a click. Fitting the drawing uses only the part of the window no panel covers, and follows when the window or a panel changes.
- The bar over a selected node looks for a place where it hides no neighbour, and shrinks to icons when that helps.
- A mind map that became a long strip grows to both sides of its root.
- `install.mjs` installs to the shared folder `~/.agents/skills` first and gives a copy only to agents that need their own; it falls back to the project when the home folder is read-only (sandboxes), copies before it swaps, and exits with 1 when nothing was installed. `AGENTS.md` steps work the same in every shell.
- Installing downloads about 0.6 MB instead of 13 MB: the README pictures and the promo video moved to the `media` branch.
- Japanese, Korean and Spanish: about 120 fixes after a line-by-line review (grammar, one word per idea, the eraser and drafts no longer share a word in Spanish, placeholders that produced broken sentences). Still not reviewed by native speakers.
- Narrow panes (down to 320 px): the rows at the top no longer overlap, the tools scroll, and the hand-over button stays in reach.

### Fixed
- When an agent added branches, a tree could grow into its neighbours, and a flow with long names or a skipped step put boxes on top of each other. What grows now pushes its neighbours aside, boxes are as wide as their words, and a flow in an update goes on from the boxes that are already there.
- In a sandbox that keeps the home folder read-only, saving failed and **Hand to agent** quietly fell back to downloading the picture while the agent kept waiting. Drafts now move to the project's `.drawprompt/home`, and a failed save never switches the hand-over off.
- A broken element can no longer blank the whole board.
- An agent's update to a map the user was not looking at waited until they opened that map, so `--read` showed the old map. While a browser has the board open, the update now lands at once, without changing what the user sees; they get a notice with an **Open** button that names the map by its title and stays while the pointer is on it.
- In an app's narrow browser pane, the side panel covered part of a live map, and the question at the top overlapped the panel. A live map in a pane up to 1100 px wide starts with the panel folded, and fitting the map leaves room for an open panel.
- A first-time tip could cover a notice with a button ("the map changed · Open"); tips now wait until it is gone.
- On a slow computer, a deeper map the agent added while the page was still saving the map above could replace the home map with an outline of the project folder, and add a second node for it. The board now counts what a page has taken but not yet saved as part of that map.
- Two hand-overs with the same title in the same second were written into one folder, and the second one's words ended up beside the first one's picture. Every hand-over now has a folder of its own, and `--latest` points at that folder instead of `latest/`, which the next hand-over replaces.
- When neither the browser's storage nor the disk took a save, the board said nothing and the work was gone after a reload. It now says so until it is saved, keeps trying, asks before the page is closed, and offers a copy (`*.drawprompt.json`) that opens again when dropped on the board.
- Two tabs or devices changing one canvas at the same moment: the later save wiped out the other's work. Each draft now has a revision number; a save based on an older one is put together with the newer one, element by element. When both changed the same words, the other version becomes a draft and the board says so. The same goes for what was drawn while the board was closed, and for two tabs of the page opened as a file.
- Deleting a draft said "deleted" even when the board did not answer, and the draft came back later. It now says it was not deleted.
- In a pane about 820 to 990 px wide, the **Pause** button of the reply row stuck out of the card at the top.
- Opening a canvas that had not been saved yet logged a 404 error in the browser console.
- `--submap "A/B"` added a second node B on the map above even when a node there already linked to `A/B`; it now opens from that node, and the reply says whether it found one or added one.

## [0.2.1] - 2026-12-09

### Added
- A one-line reply box and a **Pause** button on the top card. A typed line (or Pause) ends a waiting `--ask` at once (`DRAWPROMPT_REPLY`).
- Two tabs on the same canvas follow each other's saves.

### Changed
- An agent update waits while the user is typing, commenting or dragging; what it adds out of view gets a notice with "Fit all".
- The board no longer holds the project folder open (its working directory and log moved to `~/.drawprompt/logs`) and exits when the project's `.drawprompt` disappears.

### Fixed
- Offline edits are sent again on reconnect; one failed save no longer ends saving for the session.
- A question whose command was stopped becomes a standing line, and a later hand-over lands in the inbox.
- Cross-site requests can no longer reach the board's API.

## [0.2.0] - 2026-12-09

### Added
- One shared board per project that stays open, with a live project map the agent keeps current while it works. The user can add to it at any time; the agent can read it at any time.
- Maps inside maps: a node can open a deeper map; back with the parent button, the breadcrumb, `Alt+Up` or the browser's Back button. The **Maps · Drafts** menu shows every map as a tree and has the switch for the live map.
- Commands `--submap`, `--read`, `--status`, `--viz`, `--foreground`, `--once`.
- A Claude Code plugin manifest and the `skills` CLI install line.

## [0.1.0] - 2026-12-09

### Added
- The sketch board: pen, highlighter, boxes, circles, arrows, text, mind maps, templates, typed outlines and voice notes. One click hands the agent a PNG and a structured text brief.
- The agent can draw first (a project map, a plan, options, a guided tour); the user answers by editing, stamping (✓ ✗ ? ! Hold) and leaving notes, and the agent reads exactly what changed.
- `--live`, `--update`, `--say`, `--inbox`, `--stop`; `--map` remembers the project map; `--image` puts a screenshot on the board.
- Five languages: 简体中文, English, 日本語, 한국어, Español.
- `--lan` (off by default) lets a tablet join through a secret link.

[0.3.0]: https://github.com/LexZeon/drawprompt/releases/tag/v0.3.0
[0.2.1]: https://github.com/LexZeon/drawprompt/commit/2de5c1b
[0.2.0]: https://github.com/LexZeon/drawprompt/commit/c45f914
[0.1.0]: https://github.com/LexZeon/drawprompt/commit/e2e9b2e
