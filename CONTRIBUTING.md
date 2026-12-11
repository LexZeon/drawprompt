# Contributing

Thank you for helping. Bug reports, translations, tests on a system we have not tried (macOS, Linux, a tablet with a pen) and small fixes are all welcome.

## The rules this project keeps

- **Zero dependencies.** The skill is three files: `skills/drawprompt/SKILL.md`, the page `app/index.html` (one file, inline script and styles), and the board program `scripts/drawprompt.mjs`. Nothing to install, no build step, no network. Please keep it that way; the tests use only Node's own test runner.
- **Node.js 18 or newer** for the skill and the installer. The browser tests and the media scripts need Node 22+.
- **Every text on the board in all five languages.** A new label goes into every block of `I18N` in `index.html` (zh, en, ja, ko, es); `node tools/check-i18n.mjs` checks it. If you cannot translate, copy the English and say so in the pull request.
- **Nothing is lost.** Drafts are never hard-deleted, a failed save never loses the hand-over, and a new behaviour that changes what the agent reads is tested.
- **Private by default.** No telemetry, no update checks, `--lan` stays off unless the user asks.

## Running the tests

```bash
npm test
```

That is `node --test` on four files in `tests/`:

| File | What it checks |
| --- | --- |
| `package.test.mjs` | the page compiles, every language is complete, one version everywhere, `SKILL.md` front matter, the main branch stays small |
| `install.test.mjs` | the installer against a fake home folder |
| `bridge.test.mjs` | the board program, driven the way an agent and a browser drive it |
| `browser.test.mjs` | the board in a real headless Chrome or Edge (set `BROWSER_BIN` if it is not found) |

Every test uses its own temporary folder, a fake home folder and a free port, so it never touches your drafts or a board you have open. GitHub runs the same tests on Windows, macOS and Linux for every push and pull request.

To try the board by hand: `npm run board` (or open `skills/drawprompt/app/index.html` straight from disk).

## Pull requests

- One change per pull request, with a test when it changes behaviour.
- Say how you checked it: which system, which browser, which agent.
- Add a line under a new `## [Unreleased]` heading in `CHANGELOG.md`.
- Pictures for the README go to the `media` branch, not `main` (see `tools/media/README.md`).

## Releasing (maintainer)

1. Move the `Unreleased` notes in `CHANGELOG.md` under the new version and date; set the same version in `package.json`, `.claude-plugin/plugin.json` and the `SKILL.md` metadata (`npm test` checks they match).
2. Commit, then tag and push: `git tag v0.3.1 && git push origin main v0.3.1`.
3. The release workflow runs the tests again and publishes the GitHub release with the notes from `CHANGELOG.md` and a zip of the code.
