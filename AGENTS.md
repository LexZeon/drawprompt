# For AI agents: installing DrawPrompt

The user sent you this repository and asked you to install it. Do this:

1. Check Node.js 18 or newer is available: `node --version`. If it is missing, tell the user and stop.
2. Get the source (skip if you are already inside it): `git clone https://github.com/LexZeon/drawprompt && cd drawprompt`
3. Run `node install.mjs`. It copies the skill into the skills folder of every agent it finds on this machine and prints where it went. It installs nothing else and needs no network.
   - Only for the current project: `node install.mjs --project`
   - Your agent has no skills folder: `node install.mjs --snippet` and paste the output into its `AGENTS.md` or rules file.
4. Tell the user to restart the agent, then say "open the sketch board".

Other ways to install, if the user prefers them: in Claude Code, `/plugin install drawprompt --marketplace LexZeon/drawprompt`; with the `skills` CLI, `npx skills add LexZeon/drawprompt`.

What to tell the user after installing, in one or two sentences: the board opens in their browser and stays open; while you work you keep a map of the project on it, they can add to it at any time, and they can switch that off in the board's **Maps · Drafts** menu.

To use it right away without restarting, read `skills/drawprompt/SKILL.md` and follow it.

Do not turn on `--lan` unless the user asks: it lets other devices on the network open the board.
