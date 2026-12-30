<div align="center">

<p align="right"><a href="README.zh-CN.md"><kbd>　简体中文　→　</kbd></a></p>

<img src=".claude-plugin/icon.png" alt="" width="72">

# DrawPrompt

<b>Some things are easier to draw than to say. Sketch it, and your coding agent reads it.</b>

<a href="https://github.com/LexZeon/drawprompt/actions/workflows/test.yml"><img src="https://github.com/LexZeon/drawprompt/actions/workflows/test.yml/badge.svg" alt="Tests on Windows, macOS and Linux"></a> <a href="CHANGELOG.md"><img src="https://img.shields.io/github/package-json/v/LexZeon/drawprompt?label=version" alt="Version and changelog"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"></a> <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="Zero dependencies">

<img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/hero.gif" alt="A recording of the board: a mind map is built with the keyboard, two boxes are joined by an arrow labelled 'calls', one item is circled by hand, the panel shows the text the agent will read, and the sketch is handed over" width="100%">

<a href="#start"><b>🌱 First time? Start here</b></a> · <a href="#install">🚀 Install</a> · <a href="#features">✨ What it can do</a> · <a href="#privacy">🔒 Privacy</a> · <a href="#status">🧪 What has been tested</a> · <a href="#thanks">🙏 Thanks</a> · <a href="README.zh-CN.md">📖 中文</a>

</div>

> **Made on Windows, and tried by hand on Windows only.** On macOS and Linux the automated tests run on every push, but nobody has used it there by hand yet. Touch screens, pens, voice input and real screen readers are not tried yet either. See [What has been tested](#status).

Find the project on [GitHub](https://github.com/LexZeon/drawprompt). DrawPrompt is a skill for coding agents, with zero dependencies, open source (MIT).

It opens a sketch board in your browser. You draw, build a mind map, circle things on a screenshot, type or talk. One click hands your agent a picture plus a text version it can read line by line. It also works the other way: the agent draws how it sees your project, and you answer by fixing the picture. The board stays open: while the agent works it keeps a live map of your project there, with nodes you can click to go deeper.

<table>
<tr>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/draw.png" alt="The board with a mind map, two boxes joined by a labelled arrow, a hand-drawn circle and a typed note" width="100%"><br><sub><b>🖍️ Everything on one board</b><br>Mind maps, boxes, arrows that mean something, freehand and typed notes, mixed as you like.</sub></td>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/brief.png" alt="The Project brief template on the board: goal, users, must-have, later, explicitly not, look and feel, tech limits, definition of done" width="100%"><br><sub><b>📋 Templates</b><br>They ask exactly what an agent needs to know. Fill in the blanks.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/reads.png" alt="The right-hand panel showing the text version of the sketch: connectors, box positions and a note about freehand strokes" width="100%"><br><sub><b>👀 See what it will read</b><br>The panel on the right shows the text your agent will get.</sub></td>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/tour.png" alt="A project map drawn by the agent with done, in-progress and not-started marks, and a walkthrough card explaining one branch" width="100%"><br><sub><b>🧭 The agent draws for you</b><br>It draws the project as it sees it, marks the progress and walks you through.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/changed.png" alt="The panel listing what the user changed: three stamps, one note and the chosen option" width="100%"><br><sub><b>✅ It reads what you changed</b><br>Your stamps, notes and the option you picked reach it as a list of changes.</sub></td>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/maps-tree.png" alt="The Maps and Drafts menu showing a tree of three maps, recipe-app, Backend and Auth, with a switch labelled Live map is on" width="100%"><br><sub><b>🗺️ Maps inside maps</b><br>Every map in one tree, and a switch to turn the live map off.</sub></td>
</tr>
</table>

<p align="center"><b>🎞️ In motion</b></p>
<table>
<tr>
<td width="33%" valign="top" align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/stamp.gif" alt="A recording: the user stamps a question mark, a cross and an exclamation mark on nodes of the agent's map, sticks a note on one, and ticks option B" width="100%"><br><sub>Stamp, stick a note, tick an option</sub></td>
<td width="33%" valign="top" align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/maps.gif" alt="A recording: the project map has a blue arrow badge on the Backend node; clicking it opens the Backend map, clicking the badge on Auth service opens a third map, and the dark button at the top left goes back up" width="100%"><br><sub>Click a node to go deeper, one click back</sub></td>
<td width="33%" valign="top" align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-map.gif" alt="The mind-map tool is clicked, a main topic is typed, then two branches are added with the keyboard" width="100%"><br><sub>A mind map with Tab and Enter</sub></td>
</tr>
</table>

<p align="center"><sub>These are recordings and screenshots of the real board, driven by scripted mouse and keyboard input and sped up. The scripts are in <a href="tools/media">tools/media</a>.</sub></p>

<a id="start"></a>

## 🌱 First time? Start here

You do not need to know anything about programming for the first way. Pick one.

### Way 1: just try the board (nothing to install)

1. On the [DrawPrompt page on GitHub](https://github.com/LexZeon/drawprompt), click the green **Code** button, then **Download ZIP**. A file called `drawprompt-main.zip` lands in your Downloads folder.
2. Unpack it. On Windows: right-click the file and choose **Extract All**. On a Mac: double-click it. You get a folder called `drawprompt-main`.
3. Open that folder, then `skills`, then `drawprompt`, then `app`, and double-click **index.html**. Your web browser opens a cream-coloured page with a tool bar on the left and a panel on the right. That page is the board. It is a file on your own computer; nothing goes online.

   <img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-open.png" alt="The empty board right after opening: tools on the left, a panel with a dark button on the right" width="640">
4. Draw something. The five basic moves are shown [just below](#basics).
5. Click the big dark button on the right, **Copy image for agent**. A small message says "Image copied".
6. Go to any AI chat that can look at pictures (ChatGPT, Claude, Gemini ...), click in the message box and paste: `Ctrl+V` on Windows, `Cmd+V` on a Mac. Your sketch appears as a picture. Add a sentence saying what you want and send.

If your browser does not allow copying a picture, the board saves a file called `sketch.png` instead. Attach that file to the chat.

### Way 2: let your coding agent open the board for you

A coding agent is an AI that can work on your own computer: read and change files, run programs. Claude Code, Codex and Cursor are examples. If you already use one, this way is nicer: the agent opens the board when a picture would help, and receives your sketch by itself.

1. Open your agent as you normally do.
2. Send it this sentence, exactly:

   > Please install DrawPrompt from https://github.com/LexZeon/drawprompt by following the repository's AGENTS.md.

   The agent downloads DrawPrompt and installs it. It needs [Node.js](https://nodejs.org) for this, a free program that lets your computer run the small script that opens the board. If the agent says Node.js is missing, download the version marked **LTS** from nodejs.org, install it by clicking Next until it finishes, and send the sentence again.
3. Close the agent and open it again, so it notices the new skill.
4. Say **"Open the sketch board"**. The board opens beside the chat if your agent's app has its own browser pane, otherwise in your browser. The agent's question is shown at the top.
5. Draw. When you are done, click the big dark button on the right, **Hand to agent**. A red **SENT** stamp appears.

   <img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/sent.png" alt="The board after handing over: a red SENT stamp and the words 'Handed to your agent'" width="640">
6. Go back to your agent's chat. It already has your picture and tells you what it understood.

Not sure whether Node.js is installed? Open a terminal, the window where you type commands (Windows: press the Windows key, type `PowerShell`, press Enter. Mac: press `Cmd+Space`, type `Terminal`, press Enter), type `node --version` and press Enter. If it answers with a number such as `v22.11.0` (18 or higher), you have it.

<a id="basics"></a>

### The five things you need on the board

<table>
<tr>
<td width="55%"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-draw.gif" alt="A wavy line is drawn on the board with the mouse"></td>
<td><b>1. Draw a line</b><br>The pen is already picked when the board opens. Press the mouse button on the page, move, let go. A finger or a pen on a touch screen should work the same way.</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-box.gif" alt="The square tool is clicked, a box is dragged out, double-clicked, and the word Login is typed into it"></td>
<td><b>2. Add a box and write in it</b><br>Click the square in the left bar. Drag on the page to make the box. Double-click inside it, type, then click on an empty spot.</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-map.gif" alt="The mind-map tool is clicked, a main topic is typed, then two branches are added with the keyboard"></td>
<td><b>3. Build a mind map</b><br>Click the icon with three joined dots in the left bar. Click on the page and type the main topic. Press <kbd>Tab</kbd> to add a branch and type its name. Press <kbd>Enter</kbd> twice for another branch next to it. Press <kbd>Esc</kbd> when you are done.</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-undo.gif" alt="The undo arrow at the bottom left is clicked twice and things disappear, then the redo arrow brings them back"></td>
<td><b>4. Made a mistake? Undo</b><br>Click the curved arrow at the bottom left, or press <kbd>Ctrl</kbd>+<kbd>Z</kbd> (<kbd>Cmd</kbd>+<kbd>Z</kbd> on a Mac). The arrow next to it brings the thing back.</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-copy.gif" alt="The dark button on the right is clicked and a message says the image was copied"></td>
<td><b>5. Hand it over</b><br>Click the big dark button on the right. In Way 1 it says <b>Copy image for agent</b>: paste the picture into your chat. In Way 2 it says <b>Hand to agent</b>: go back to the chat.</td>
</tr>
</table>

Nothing you draw is lost if you close the page: the board saves by itself and shows the same drawing next time. The rest of this page is the reference for people who want the details.

<a id="install"></a>

## 🚀 Let your agent install it

Send your agent (Claude Code, Codex, Cursor, OpenCode, Gemini CLI ...) this sentence:

> Please install DrawPrompt from https://github.com/LexZeon/drawprompt by following the repository's AGENTS.md.

**To the agent installing it:** read [AGENTS.md](AGENTS.md) in full first and follow its five steps. Once it is installed, do not skip step 5: tell the user in a sentence or two where it went, where the board opens (in your app's own browser pane if it has one), and that the live map can be switched off in the **Maps · Drafts** menu.

Restart your agent, then just say what you want:

| Say this | What happens |
| --- | --- |
| **"Open the sketch board"** · "Let me draw it" | The board opens. Draw, then click **Hand to agent** (or `Ctrl+Enter`). |
| **"Draw me the project map"** | The agent draws how it sees the project. You fix it on the picture. |
| "Draw your plan" · "Give me options to pick from" | You cross out, reorder, stamp, or tick one. |
| Nothing: it is the default | Once the board is open it stays open. The agent keeps the project map current while it works; you can stamp **Hold**, add a node or leave a note at any time. |
| "Draw the backend in more detail" | The agent adds a deeper map. The node gets a blue ↳; click it to go in. |
| "Stop updating the map" | Or flip the switch in the **Maps · Drafts** menu. The board then opens only when the agent asks you something. |
| "Let me change that last sketch" | The same draft opens again. |

**Updating:** send your agent the same sentence again. The new version replaces the old one; your drafts and maps are kept. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

No account, no key and no paid service. The board runs on your own computer, and the installer only ever writes its own `drawprompt` folder.

<details>
<summary>Show the details</summary>

Or pick the way your tools already use:

| With | Run |
| --- | --- |
| Claude Code (plugin) | `/plugin install drawprompt --marketplace LexZeon/drawprompt` |
| Claude Code before 2.1.275 | `/plugin marketplace add LexZeon/drawprompt`, then `/plugin install drawprompt@drawprompt` |
| The `skills` CLI (many agents) | `npx skills add LexZeon/drawprompt` |
| Nothing but Node.js | the two lines below |

To do it by hand you need [Node.js](https://nodejs.org) 18 or newer, nothing else.

```bash
git clone --depth 1 https://github.com/LexZeon/drawprompt
node drawprompt/install.mjs
```

Run both from your project folder; the two lines are the same in PowerShell, cmd, bash and zsh. The `drawprompt` folder can be deleted afterwards. To update, run the two lines again.

A skill is just a folder with a `SKILL.md` in it, so the installer does one simple thing: it copies that folder to the shared skills folder `~/.agents/skills`, which Codex, Antigravity, OpenCode, DeepSeek Harness and other agents read, and gives a copy to each agent it finds that only reads a folder of its own (Claude Code, Antigravity, Gemini CLI, Cursor, Copilot, Windsurf, Goose, Amp). When an agent runs it inside a sandbox that keeps your home folder read-only, it installs into the current project's `.agents/skills` instead and says so.

| You want | Run |
| --- | --- |
| Only the current project | `node drawprompt/install.mjs --project` |
| Only one agent | `node drawprompt/install.mjs --agent claude-code` |
| Any other skills folder | `node drawprompt/install.mjs --dir <path>` |
| An agent without skills | `node drawprompt/install.mjs --snippet`, then paste the output into its `AGENTS.md` or rules file |
| Remove it (your drafts stay) | `node drawprompt/install.mjs --uninstall` |

</details>

<a id="features"></a>

## ✨ What it can do

**You draw**

- ✏️ **Freehand** with a pen that follows pressure. Stylus tail eraser, palm rejection and two-finger zoom on touch screens.
- 🌳 **Mind maps and trees, mixed as you like.** Press `M` and click, `Tab` adds a child, `Enter` adds a sibling. Layout is automatic. Any branch can grow the other way: select its node and press **As tree** or **As mind map**.
- 🔗 **Arrows that mean something.** Drag from one shape to another and tap a label: depends on, calls, data flow, contains, then, causes.
- 📋 **Templates that get you understood in one go.** The Project brief lays out the goal, the users, what is in and out of scope, the limits and what counts as done. Also: add a feature, fix a problem, system layout, user journey, flowchart, wireframe, timeline, compare, writing outline, study plan, trip plan.
- ⌨️ **No drawing needed.** Type notes, type an indented outline that becomes a mind map, or dictate.
- 🖼️ **Mark up a screenshot.** Paste or drop an image and circle things on it.
- 📎 **Drop in files, folders and pictures.** Each file becomes a card with an icon. Drop it on a block and it hangs there and travels with it. The agent gets the file's address on your computer, so it opens the real thing. Pasting a path, or dragging one out of your editor, makes a card too.
- 🧷 **Everything can be connected.** A line can start and end on anything: a block, a piece of text, a picture, a file, even a freehand scribble. Every connection is written out for the agent as "A → B".

**The agent draws**

- 🗺️ **Project map.** The agent shows the structure it has in mind. Nodes can point at real files.
- ✅ **Stamps and notes.** Select anything and tap ✓ ✕ ? ! or **Hold**, or stick a note on it (typed or spoken).
- 🧭 **Plans and options.** The agent lays out steps or two to four choices. You answer on the picture.
- 📡 **Live map, on by default.** The board stays open while the agent works. It marks progress, and it reads your stamps, notes and new nodes without waiting for a full hand-over.
- 🪜 **Maps inside maps.** Any node can open a deeper map. Breadcrumb, a back-to-parent button, a tree of all maps, and per-map undo.
- 🎬 **Walkthrough.** The agent lights up nodes one by one with a sentence each.

**Around it**

- 💾 **Drafts are never lost.** Everything auto-saves; reopen, revise and send again. Delete only moves to the bin. Two tabs or devices on the same canvas are put together, so neither wipes out the other; if you both change the same words, the other version becomes a draft. If nothing can be written, the board says so, keeps trying and offers a copy to download; drop that file back on the board to open it.
- 📌 **Each project remembers its map.** Next time it opens the one you corrected.
- 📱 **Draw on a tablet.** With `--lan`, a device on the same network opens the board through a link that carries a secret key. Off by default.
- 🪟 **Sits beside the chat.** In an app with its own browser pane (Claude desktop, Codex, Antigravity and the like) the agent opens the board there instead of in a separate browser window. It fits a narrow pane.
- 🌍 **Five languages:** 简体中文, English, 日本語, 한국어, Español. The board follows your browser and has a language menu. The text handed to the agent follows the same language.
- 🪶 **Zero dependencies.** One HTML file and one Node script.

<a id="both-ways"></a>

### 🔁 Talk through the picture

This is the part that is different from a plain whiteboard. The agent draws first, with marks for what is done, in progress and not started. You do not write a reply. You stamp, rename, drag, cross out or tick an option. Handing the picture back unchanged means "yes, that is right", and you can go back and forth on the same picture for as many rounds as you need.

<p align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/reply.png" alt="A project map drawn by the agent, with the user's stamps on it: a question mark, an exclamation mark, a cross, two notes, and a tick on option B" width="720"></p>

<details>
<summary>Show the details</summary>

What the agent reads back from that picture:

```markdown
## What the user changed (compared with the agent's version)
- "Voice next-step" renamed to "Hands-free next step"
- Stamped "Fuzzy match" as "has a question"
- Note on "Fuzzy match": Is plain substring enough?
- Stamped "Cook mode" as "important / do first"
- Stamped "Share a recipe" as "no / rejected"
- Note on "Share a recipe": Not in v1
- Stamped "B: Cook mode first" as "fine / agreed"
```

When you draw for the agent, it receives a picture like this one:

<p align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/demo.png" alt="A sketch exported by DrawPrompt: a mind map, three connected boxes, handwriting and a highlighted note" width="720"></p>

together with text like this (from [docs/demo-brief.md](docs/demo-brief.md)):

```markdown
## Mind map / tree
- Recipe app
  - Must have
    - Add by photo
    - Search by ingredient
    - Cook mode
## Connectors / relations
- "Phone" → "API" (calls)
- "Add by photo" → "OCR service" (depends on)
```

</details>

<a id="live-map"></a>

### 🗺️ A map that stays with you

Once the board has been opened in a project, it stays open in a browser tab and the agent keeps a map of the project on it. You do not have to ask.

<p align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/maps-deep.png" alt="The board two levels deep: a dark button says back to Backend, a breadcrumb reads recipe-app, Backend, Auth, the top card says Agent says: Working on Login now, and the Auth map shows Sign up done, Login in progress, Tokens and Password reset not started" width="860"></p>

- **There is always one home map.** The agent marks what it is working on (◐), what is done (●) and what it has not touched (○), and says one line at the top when something matters.
- **Maps open into maps.** A node with a blue ↳ has a deeper map behind it; click the ↳ to go in. The dark button at the top left takes you back.
- **You can add at any time.** Add a node, stamp one, write a note, draw on it. The agent sees it a few seconds later, without you handing anything over.
- **Say a line, or say stop.** The card at the top has a reply box: type a sentence, press <kbd>Enter</kbd>, and the agent reads it at its next step. **Pause** asks it to stop and check with you before going on.
- **You are in charge of it.** The switch in the **Maps · Drafts** menu turns the live map off; the board then opens only when the agent asks you something.

<details>
<summary>Show the details</summary>

- Maps work from the keyboard too: select a node and press <kbd>Alt</kbd>+<kbd>↓</kbd> to go in, <kbd>Alt</kbd>+<kbd>↑</kbd> to go back, or use your browser's Back button. The breadcrumb shows where you are, and the **Maps · Drafts** menu lists every map as a tree.
- The agent can look at any map whenever it needs to. If it is waiting for your sketch, the line you type in the reply box counts as your answer and it carries on at once.
- **Ask for more detail on the spot.** Select a node and click **Deeper map**: a new map opens with that node at its centre. Draw it yourself, or leave it and the agent fills it in.
- **Undo works everywhere.** <kbd>Ctrl</kbd>+<kbd>Z</kbd> and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>, or the arrows at the bottom left. Each map keeps its own history, and something the agent just changed is one undo step like any other.
- Removing a map from the list keeps the drawing as a draft.

</details>

### 🧩 Use it without an agent

Double-click `skills/drawprompt/app/index.html`, draw, click **Copy image** and paste it into any chat that can see pictures. Or keep a board open yourself, click **Save to project** when you are done, then tell any agent to look at `.drawprompt/latest`:

```bash
node skills/drawprompt/scripts/drawprompt.mjs --serve
```

### ⌨️ Shortcuts

<details>
<summary>Show the details</summary>

| Key | Does |
| --- | --- |
| `V` `P` `H` `E` | Select / pen / highlighter / eraser |
| `R` `O` `A` `T` `M` | Box / circle / arrow / text / mind map node |
| `Tab` `Enter` | On a selected node: add child / add sibling |
| Double-click, `F2`, `Enter` | Edit text (boxes, circles and arrows take text too) |
| `1`–`6` | Colour |
| `Shift+T` | Tidy up: lay the whole canvas out by what belongs together |
| `+` `-` `0`, wheel | Zoom in / out / life size (the % at the bottom opens a menu with all of these) |
| `Shift+1` `Shift+2` | See everything / see what is selected |
| Space-drag, right-drag, `Shift`+wheel | Move the canvas (two fingers on a touchpad do too) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Alt+↑` / `Alt+↓` | Back to the parent map / into the selected node's map |
| `Ctrl+Enter` | Hand to agent |

</details>

<a id="privacy"></a>

## 🔒 Privacy

- The board runs on your computer. The script only answers requests from `127.0.0.1`, and nothing is uploaded.
- While the live map is on, the agent can read what is on the board at any time, not only when you click **Hand to agent**. The board says so next to the button. Turn the switch off in the **Maps · Drafts** menu if you want it to see a picture only when you hand it over.
- A sketch enters the agent's context like any picture you send it.

<details>
<summary>Show the details</summary>

- A file you drop on the board is looked up in your project folder (same name, size and time), so the agent gets its real address. A file from somewhere else is copied into the project's `.drawprompt/files/` when it is 20 MB or smaller; a bigger one is not copied, and its card asks you to paste the path. The board never searches the rest of your disk. These addresses are part of the text the agent reads.
- `--lan` is off unless you ask for it. When on, other devices need the secret key in the link.
- Voice input uses your browser's built-in speech recognition and starts only when you tap the microphone. Some browsers send the audio to their own cloud service. If that matters to you, use system dictation (`Win+H` on Windows, `Fn` twice on a Mac) or type.
- Drafts live in `~/.drawprompt/drafts` (or the project's `.drawprompt/home/drafts` when the agent's sandbox keeps the home folder read-only); delete only moves them to `.trash`. What you hand over goes into the project's `.drawprompt/` folder, which carries its own `.gitignore` so sketches are not committed by accident.
- What the design protects against, and how to report a security problem: [SECURITY.md](SECURITY.md).

</details>

<a id="status"></a>

## 🧪 What has been tested

Built with Claude, and checked on one Windows 11 computer.

- **Tried by hand:** the board's main features, the live map and maps inside maps, dropping files in, narrow panes and phone width. The install sentence was run in the Codex and Antigravity desktop apps; sketches were drawn and handed over in their browser panes and in the Claude desktop app's.
- **Automated tests:** 30-odd tests on every push, on Windows, macOS and Linux with Node 18 and 24.
- **Not tried yet:** voice input, a real touch screen or stylus, a real tablet over `--lan`, a real screen reader; nobody has used it by hand on macOS or Linux; no native speaker has reviewed the Japanese, Korean or Spanish.

<details>
<summary>Show the record for each version</summary>

- **Tried by hand in a browser:** drawing, boxes, arrows, text, mind maps, templates, stamps and notes, options, hand-over, reload keeping your edits, the agent's map and the change list, the live board, and narrow and phone-width windows.
- **The live map and maps inside maps (new in 0.2):** tried in a desktop browser against a board started from the command line: going into a map and back (badge, button, keys, browser Back), the map tree, the on/off switch, undo and redo across maps, the agent adding maps and nodes while the page is open, and the agent reading a map without a hand-over. `claude plugin validate` passes. Not tried: the `/plugin install` and `npx skills add` lines end to end, and an agent that kills background processes (use `--live --foreground` there).
- **The reply box, Pause and the hardening pass (0.2.1):** tried on Windows in the same way: a typed line ending the agent's wait at once, Pause reaching the inbox, two tabs on one map following each other, an agent update arriving while a node is being typed (it waits for the edit to end), a question whose command was killed (the later hand-over lands in the inbox), a hand-over while a file in `latest/` is locked by another program, renaming the project folder while the board runs, `--stop` followed at once by a start, and the board giving up when its `.drawprompt` folder disappears. Not tried: a computer going to sleep while a question waits, and all of this on macOS or Linux.
- **Files on the board, lines to anything, and the new installer (0.3.0):** tried on Windows in the Claude desktop app's own browser pane, against a board started from the command line: dropping one file and several at once; a file that is in the project (its address is found); a file from elsewhere (a copy lands in `.drawprompt/files`); a file over 20 MB (no copy, the path typed into the card); a pasted path and a pasted folder path; hanging a file or a picture on a node, a box and a piece of text, dragging it off and onto another node; the mind map making room for what hangs on a node; a line from a file to a node and from a freehand stroke to a file; rubbing out a stroke that has a line on it; undo, reload, the hand-over and the agent reading the board; all at 1360, 620 and 480 px wide. The drops were simulated by a script: a real drag from the file manager, and dropping a folder, have not been tried. The installer was run against a throwaway home folder: first install, update, a home folder that cannot be written (it falls back to the project), running it from inside the download, uninstall. Codex and Antigravity were each asked, without running any command, whether they see the skill: both found it in `~/.agents/skills` and in a project's `.agents/skills`. The install sentence from start to finish has **not** succeeded unattended on any agent yet: Antigravity cloned the repository and then stopped at the install command, which needs the user's approval; Codex could not start its Windows sandbox without an administrator prompt; DeepSeek Harness had no API key on its command line. Also not tried: the board inside Codex's or Antigravity's own browser pane.
- **In the agents' own desktop apps (0.3.0, 10 December 2026):** the install sentence was typed into the Codex and Antigravity desktop apps on Windows, each in an empty test project, pointing at a copy of this repository on disk instead of GitHub (the new version was not pushed yet). Codex finished in about a minute and a half without asking anything: the skill went to `~/.agents/skills` and four agents' own folders; its own review refused to delete the downloaded folder, and it said so. Antigravity's sandbox keeps the home folder read-only, so the installer put the skill in the project's `.agents/skills`, as designed, and the download was removed; about one minute. Both then opened the board in their own browser pane; a sketch was drawn there with the mouse and handed over, and both described it correctly. Antigravity asks once before its browser may act on the board's address. Codex's pane is about 320 px wide: the rows at the top overlapped and the hand-over button was out of sight, both fixed and checked again in that pane. DeepSeek Harness needs one approval from the user: Git does not run in its sandbox, so it asks to run that one download outside it. Once allowed, it installed into the project (its sandbox keeps the home folder read-only too) and removed the download. It has no browser pane, so the board opened in the system browser; the sketch was drawn from a second browser on the same address. This turned up a real fault: with a read-only home the board could not save drafts, and "Hand to agent" quietly fell back to downloading the picture while the agent kept waiting. Both ends are fixed (drafts then go to the project's `.drawprompt/home`, and a failed save no longer switches the hand-over off) and were checked again in that sandbox: it read the sketch correctly and drew a map of it back. Once the version was on GitHub, the sentence with the GitHub address was run once more, through Antigravity's command line in an empty folder: the skill went into the project, the download was removed, and the installed files matched this repository. Codex and DeepSeek Harness have not been run against the GitHub address. A real drag from the file manager is still untried.
- **The beginner steps above:** Way 1 was walked through in Edge on Windows, with the board opened straight from a copy of this repository on disk. For Way 2, the installer and the board were run from the command line. Not tried: Firefox and Safari opened from disk, a Mac, and a brand-new agent following the install sentence from start to finish.
- **Automated tests (on every push):** `npm test` runs 30-odd tests with no dependencies. They cover the board program (page, API guards, drafts, hand-over, shared board, inbox, sub-maps, ask-and-wait, a read-only home folder), the installer (against a fake home: install, re-install, uninstall keeping drafts, read-only home, refusing to replace someone else's folder), and the board in a real headless Chrome / Edge driven with mouse and keyboard: draw a box, name it and hand it over; a failed save still hands over; a 320-pixel pane; five languages; every button has a name a screen reader can say, in every language; dark mode (the agent still gets a light picture); a 331-node map (on the author's computer, 95% of frames within 17 ms while panning). GitHub runs them on Windows, macOS and Linux with Node 18 and 24.
- **Not losing work (0.3.0):** two headless browsers changing one map in the same half second, both rewriting the same words, one of them drawing on while the board is closed, both the browser's storage and the disk refusing a save, and four hand-overs with the same name in one second (automated tests); putting two versions together was also run 20,000 times with random edits. Not tried: a really full disk or browser (the refusal was simulated), and two real devices over `--lan`.
- **Not tried yet:** voice input, a real touch screen or stylus, a real tablet over `--lan`, the "open file" button, a real screen reader (NVDA, VoiceOver); on macOS and Linux only the automated tests have run, nobody has used it there by hand yet.
- **Translations:** 日本語, 한국어 and Español were translated by Claude and then checked line by line by Claude once more (grammar, consistent words, machine-translation phrasing). No native speaker has reviewed them yet; corrections are welcome.

</details>

<a id="customize"></a>

## 🔧 Change it yourself, keep building

To change how the board looks, add a feature or add a language, just ask your agent in plain words. Have it read [CONTRIBUTING.md](CONTRIBUTING.md) first: it lists the rules this project keeps (zero dependencies, every language complete, nothing lost, private by default). Every design decision and the reason behind it is recorded in [docs/claude/decisions.md](docs/claude/decisions.md) (in Chinese).

## 💻 Development

<details>
<summary>Show the details</summary>

```bash
npm test
node tools/check-i18n.mjs
```

`npm test` uses only Node's own test runner, with nothing to install; the browser tests need Chrome or Edge on the computer. `check-i18n` lists which words a language is missing.

**How it works**

```
agent ──runs──▶ drawprompt.mjs ──opens──▶ the board in your browser (127.0.0.1)
                     ▲                          │ drafts auto-save
                     │                          ▼
   stdout: image path + text   ◀── Hand to agent ── ~/.drawprompt/drafts
   <project>/.drawprompt/<time>/sketch.png · sketch.md · scene.json
```

The script waits until you click **Hand to agent**, prints the result and exits, so the agent does not poll.

The board itself is a small background process, one per project, started the first time the agent uses it. That is what lets the map stay open between questions. It listens on `127.0.0.1` only, remembers the project's maps in `.drawprompt/atlas.json`, and exits by itself after eight hours with no browser and no agent. To close it now, run the script with `--stop` (your drafts and maps are kept). `--viz off` goes back to a board that opens for one question and closes (one that is already open stays until `--stop`). The process does not hold on to your project folder: you can rename or move the folder while it runs, and the board then closes by itself within half a minute.

[skills/drawprompt/SKILL.md](skills/drawprompt/SKILL.md) is what the agent reads. `node skills/drawprompt/scripts/drawprompt.mjs --help` lists every option.

**Add a language:** copy the `en` block inside `I18N` in `skills/drawprompt/app/index.html`, rename it to your language code, and translate. Anything you leave out shows in English.

**The README pictures and recordings** are made from the real board by the scripts in [tools/media](tools/media), and live on the `media` branch, not on `main`.

</details>

<a id="thanks"></a>

## 🙏 Thanks

DrawPrompt would not exist without these tools, open-source projects and makers.

Special thanks to **Anthropic Claude / Claude Code**: DrawPrompt's code, tests, recordings and documentation were all made together with Claude.

| Thanks to | Contribution |
|---|---|
| **[Excalidraw](https://github.com/excalidraw/excalidraw)** | Reference for the hand-drawn feel. |
| **[tldraw](https://github.com/tldraw/tldraw)** | The idea of drawing it first, then letting the AI build it. |
| **[agent-canvas](https://github.com/WHQ25/agent-canvas)** and similar skills that let an agent draw on a canvas | Inspiration. DrawPrompt mainly goes the other way: a person draws for the agent, and the picture is turned into text. |
| **Agent Skills** (a folder with a `SKILL.md`) | One folder installs into many agents. |
| **Codex, Antigravity, DeepSeek Harness** | Installing and using it inside their desktop apps and command lines turned up several real faults. |
| **Node.js, Chromium / Microsoft Edge** | The runtime. The automated tests and the recordings use the browser's own debugging interface and video encoder, with nothing else to install. |

The code is an independent implementation with no third-party dependencies.

Thanks also to everyone who tries DrawPrompt, reports a problem or shares an idea. Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Translation fixes and tries on systems we have not tested are very welcome.

[MIT license](LICENSE).
