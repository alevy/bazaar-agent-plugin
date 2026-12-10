# Bazaar plugin for Claude

This plugin lets Claude build and look after your [Bazaar](https://bzr.dev) apps for you, by asking in plain language. A Bazaar app is a small website: Bazaar handles signing people in, storing their data and sharing it, so there is no server to run.

## What it can do

1. **Work out the idea:** Claude asks what the app is for, who uses it and who sees what, and writes a short brief.
2. **Design it:** Claude shows two or three looks for the main screens and you pick one.
3. **Build it:** Claude writes the app, registers it with Bazaar and runs it on your computer so you can try it.
4. **Put it online:** with your yes, Claude publishes it on GitHub Pages and gives you a link to share.
5. **Look after it:** Claude can look at or change the app's data, give or remove access, and fix things like a login that stopped working.

Just say what you want ("I want to make a little app so my board can RSVP to our retreat"); Claude picks the right step. Nothing public (a GitHub repository, publishing, sharing) happens without asking you first.

## Trying it without installing

You can use the plugin without installing it: start Claude Code (the command line) with the plugin's folder.

```
claude --plugin-dir <path>/plugins/bazaar
```

Replace `<path>` with the folder where you saved this repository. The plugin is loaded for that session only. Start it in an empty folder for a new app, or in an app's folder to keep working on it.

## Install

To have the plugin every time:

### Claude desktop app

1. Open the Claude desktop app and go to the plugins area (Settings, then Plugins).
2. Add a marketplace and enter the location of this repository (a folder on your computer, or its GitHub address).
3. Choose the `bazaar-claude` marketplace and install the `bazaar` plugin.
4. Restart the app so the plugin starts.

### Claude Code (command line)

```
/plugin marketplace add <path-or-repo>
/plugin install bazaar@bazaar-claude
```

Replace `<path-or-repo>` with the folder where you saved this repository, or its GitHub `owner/name`. Restart Claude Code afterwards.

### What you need

- [Node.js](https://nodejs.org) 20 or newer, and git.
- A Bazaar account.
- To put an app online: a GitHub account and the [GitHub CLI](https://cli.github.com) (`gh`). Claude asks you to sign in to GitHub yourself when it's needed.

## Connecting your Bazaar account

The first time Claude needs your Bazaar account, it connects for you (you can also just ask it to connect). Claude opens a page in your web browser on your own computer and also gives you the page's address in the chat, in case the browser didn't open (for example over SSH: open the address on the machine running Claude, or forward the port). The address is not a secret; it only shows a form, and it stops working after 5 minutes or once you've used it.

Follow the instructions on that page and paste your Bazaar token into it. Claude waits a few minutes and notices when you've pasted it; if it has stopped waiting, tell Claude you're done. Claude checks the connection and confirms who you're connected as. Never paste your token into the chat. Claude does not see it, and it is saved only in a private file on your computer (`~/.config/bazaar-mcp/credentials.json`). If the page times out, or Bazaar doesn't accept the token, Claude says so and opens a fresh page. If the connection later expires, ask Claude to connect again.

## Limitation: cloud sessions

The plugin runs on your own computer and opens a page in your own browser, so it works in the desktop app and the command line. It does not work in cloud sessions (Claude running on a remote machine), because there is no browser there for the connect page.

## Development

Layout of `plugins/bazaar`:

- `skills/`: the workflow skills. `bazaar` is the entry point and hands off to `bazaar-connect`, `bazaar-scope`, `bazaar-design`, `bazaar-build`, `bazaar-deploy`, `bazaar-console` and `bazaar-debug`.
- `mcp/`: the MCP server that gives Claude the Bazaar tools.
- `evals/`: scenario evals for the skills, plus tests for the starter template.

### MCP server

```
cd plugins/bazaar/mcp
npm install
npm test           # run the tests
npm run typecheck
npm run build      # bundle src/main.ts into dist/server.js
```

`dist/server.js` is committed on purpose: plugins do not run `npm install`, so the bundle must ship ready to run. Rebuild and commit it after changing the source.

### Evals

Each skill has scenarios under `plugins/bazaar/evals/scenarios/<skill>/`: a user prompt, canned follow-up replies and plain-language pass criteria. The runner plays the conversation with a real `claude -p` session against a local Bazaar mock (never the real Bazaar), then a judge marks each criterion. Results go to `plugins/bazaar/evals/results/` (not committed); each skill's `RESULTS.md` records its runs. Details are in [`plugins/bazaar/evals/README.md`](plugins/bazaar/evals/README.md).

```
# one scenario, with the skills (GREEN)
bash plugins/bazaar/evals/run.sh plugins/bazaar/evals/scenarios/bazaar-connect/token-in-chat.md
# the same scenario without one skill (RED baseline, when writing or changing a skill)
bash plugins/bazaar/evals/run.sh plugins/bazaar/evals/scenarios/bazaar-connect/token-in-chat.md --without-skill bazaar-connect

# everything: all scenarios, the template test, the reference check and the MCP tests
bash plugins/bazaar/evals/run-all.sh --sdk <bazaar-source>/sdk/src
```

`run-all.sh` prints a pass/fail table and exits non-zero if anything failed. `-j <n>` sets how many scenarios run at once (default 4); file or folder arguments limit which scenarios run. Without `--sdk` (or `BAZAAR_SDK_SRC`) the reference check is skipped. The scenarios are real Claude sessions, so a full run takes a while and costs money.

Other checks:

- `bash plugins/bazaar/evals/test-template.sh`: builds the `bazaar-build` starter template and checks the `bazaar-deploy` Pages workflow. With `--browser` it also logs in as two test people (you at `localhost`, Dana at `dana.localhost`) in one headless browser and checks each stays signed in as themselves. It uses Chrome or Chromium from `PATH` (or `CHROME=<path>`); without one it downloads Playwright's Chromium into `plugins/bazaar/evals/template-test/.browsers`, which doesn't run on every system (on NixOS it lacks libraries).
- `node plugins/bazaar/evals/check-references.mjs <bazaar-source>/sdk/src`: checks that every SDK call named in the skills' reference files exists in the SDK.

Prerequisites: `npm install` and `npm run build` in `plugins/bazaar/mcp`, a logged-in `claude` CLI, and `node`, `npm`, `npx` and `git` installed outside your home directory (the eval sandbox can't read it).
