# For AI agents: installing DrawPrompt

The user sent you this repository and asked you to install it. DrawPrompt is an Agent Skill: a folder with a `SKILL.md` in it. Do this, one command at a time, from the user's project folder (your workspace). The commands are the same in PowerShell, cmd, bash and zsh.

1. `node --version` must print 18 or newer. If Node.js is missing, tell the user and stop.
2. Download it (skip this if you already have the folder):

   ```
   git clone --depth 1 https://github.com/LexZeon/drawprompt
   ```

   If your sandbox blocks the network, ask the user to approve this one command. Do not look for another way around the block. If your harness refuses a command and has no way to ask (a headless run), stop and give the user the two commands of steps 2 and 3 to run themselves.
3. Install. Stay in the project folder; do not `cd` into the download:

   ```
   node drawprompt/install.mjs
   ```

   It copies the skill to the shared skills folder `~/.agents/skills` and to every agent it finds that needs a copy of its own, and prints where it went. If your sandbox keeps the home folder read-only, it installs into this project (`.agents/skills`) instead and says so. It installs nothing else and needs no network. Exit code 0 means installed; anything else prints what to do next.
4. The downloaded `drawprompt` folder is not needed any more. Delete it if you created it inside the user's project. If your harness refuses the deletion, leave it and tell the user they can delete that folder.
5. Tell the user in one or two sentences: where it was installed; that the board opens beside the chat if your app has its own browser pane, otherwise in their browser, and stays open; that while you work you keep a map of the project on it, they can add to it at any time, and they can switch that off in the board's **Maps · Drafts** menu.

If the user asked you to open the board too, do it now. **Does your app have its own browser or preview pane** (Claude desktop, Codex, Antigravity, Cursor, VS Code and the like)? Open the board there: start it with `--live --no-open` and open the `http://127.0.0.1:...` link it prints in that pane. Without such a pane, leave `--no-open` off and their default browser opens.

The skill works right away: read the `SKILL.md` the installer points to and follow it. An agent that was already running may list it as a skill only in a new chat or after a restart.

Other choices:

- Only this project: `node drawprompt/install.mjs --project`
- Your agent reads some other folder: `node drawprompt/install.mjs --dir <its skills folder>`
- Your agent has no skills at all: `node drawprompt/install.mjs --snippet` and paste the output into its `AGENTS.md` or rules file.
- If the user prefers them: in Claude Code, `/plugin install drawprompt --marketplace LexZeon/drawprompt`; with the `skills` CLI, `npx skills add LexZeon/drawprompt`.
- Remove it again: `node drawprompt/install.mjs --uninstall` (drafts are kept).

Do not turn on `--lan` unless the user asks: it lets other devices on the network open the board.
