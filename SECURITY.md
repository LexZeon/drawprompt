# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use **Report a vulnerability** on the repository's [Security tab](https://github.com/LexZeon/drawprompt/security/advisories/new); only the maintainer sees it. Say what you did, what happened, and which version (`node <skills folder>/drawprompt/scripts/drawprompt.mjs --version` prints it).

You should hear back within a week. A fix goes into the next release, and the advisory is published once that release is out.

Only the latest release gets fixes.

## What DrawPrompt does and does not do

DrawPrompt is a local program. Knowing how it is meant to work makes it easier to tell what is a problem:

- **Nothing leaves the computer.** The board program and the page make no network requests to anywhere but the board itself. There is no telemetry, no update check, no account.
- **The board listens on `127.0.0.1` only.** It refuses a request whose `Host` is not `127.0.0.1:<port>` or `localhost:<port>` (DNS rebinding), whose `Origin` is another site, or whose `Sec-Fetch-Site` says it came from another site. The routes the agent's own commands use need a random key that is written to the project's `.drawprompt/live.json` and nowhere else.
- **`--lan` is off unless the user asks for it.** With it, the board also listens on the local network, and every request needs the secret key from the link (compared in constant time); the key is then kept in an `HttpOnly`, `SameSite=Strict` cookie.
- **Files.** The board writes only inside the user's drafts folder (`~/.drawprompt`, or `<project>/.drawprompt/home` when the home folder is read-only) and the project's `.drawprompt` folder. Draft ids are checked against a strict pattern before they are used in a path. A dropped file is looked up only inside the project; a file from elsewhere is copied into `.drawprompt/files` (20 MB at most), never read from its original place.
- **Drafts are never hard-deleted**: deleting one moves it to `drafts/.trash`.
- **The installer** writes only its own `drawprompt` folder in skills folders, and never replaces a folder with that name that is not DrawPrompt.

Things that are by design and not a vulnerability: the agent can read the board while the live map is on (the board says so, and the switch is in the **Maps · Drafts** menu); a sketch enters the agent's context like any picture; anyone who has the `--lan` link can read and change the drafts while that board runs.
