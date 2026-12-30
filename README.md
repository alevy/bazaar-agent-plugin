# Bazaar plugin for Claude and Codex

Lets Claude or Codex build and look after your [Bazaar](https://bzr.dev) apps, by asking in plain language. A Bazaar app is a small website: Bazaar signs people in, stores their data, handles sharing and hosts the site, so there is no server to run.

The plugin is skills plus a pointer to Bazaar's MCP server. The server itself lives in [Bazaar](https://github.com/bzr-sys/bazaar) (`mcp/`), not here.

## What it can do

1. **Work out the idea:** what the app is for, who uses it and who sees what, as a short brief.
2. **Design it:** sketches of each screen for a bigger app, then two or three looks to pick from.
3. **Build it:** write the app and run it on your computer, to try as yourself and as a few pretend people.
4. **Put it online:** publish it on Bazaar at its own address, `https://<app>.bzr-apps.dev`, with a link to share. Other hosts (surge.sh, GitHub Pages, your own domain) work too, if you ask.
5. **Look after it:** look at or change its data, give or remove access, undo an update, fix what broke.

Just say what you want ("I want to make a little app so my board can RSVP to our retreat"). Nothing public happens without asking you first.

## Install

### Claude Code

```
/plugin marketplace add alevy/bzrai
/plugin install bazaar@bazaar-claude
```

Restart Claude Code, then connect your account: type `/mcp`, pick **bazaar**, then **Authenticate**.

### Claude desktop app

Settings, then Plugins: add a marketplace with this repository's address, install **bazaar**, and restart the app.

### Codex

```
codex plugin marketplace add alevy/bzrai
codex plugin add bazaar@bazaar-claude
codex mcp login bazaar
```

Then start a new session.

### Only the MCP server, without the skills

Any MCP client that supports remote servers with OAuth can use `https://api.bzr.dev/mcp`:

```
claude mcp add --transport http bazaar https://api.bzr.dev/mcp
codex mcp add bazaar --url https://api.bzr.dev/mcp
```

On claude.ai: Settings, Connectors, add a custom connector with that address.

### What you need

- A Bazaar account, to put an app online or to work with a live one. Trying an app on your own computer needs none.
- [Node.js](https://nodejs.org) 24 or newer, to test on your computer, and to publish while Bazaar's server doesn't offer its publishing tool (`apps_deploy`) yet.

Connecting opens Bazaar's own page, where you press **Allow**. Publishing uses the same connection when Bazaar's server offers the `apps_deploy` tool; until then it asks once more, for the command-line tool that uploads the site. No password or token goes through the chat, and you can end either under **Account → Connected tools** on cloud.bzr.dev.

## Testing as several people

On your own computer, the app first runs against a **test copy of Bazaar** with pretend people, for example Dana and Sam. You open the app at `http://localhost:5173/`, Dana at `http://dana.localhost:5173/`, and so on; each address keeps its own login, so everyone can be logged in side by side. Logging in only asks for the person's email, such as `dana@example.com`. Use Chrome or Firefox: Safari doesn't reliably open the `name.localhost` addresses.

Nothing there is real, and it's gone when the test copy stops. It doesn't come along when the app goes online.

## Cloud sessions

When Claude or Codex runs on another machine, the Bazaar tools, scoping, design and building work, against your real account. The test copy's links don't open in your browser, and publishing to Bazaar's hosting needs a session on your own computer until Bazaar's server offers `apps_deploy`. A cloud environment's network settings must allow `api.bzr.dev`.

## What's in here

| Path | What it is |
|---|---|
| `.claude-plugin/marketplace.json` | The marketplace, read by both Claude Code and Codex |
| `plugins/bazaar/.claude-plugin/`, `.codex-plugin/` | The plugin's manifest for each. Keep the versions the same |
| `plugins/bazaar/.mcp.json` | The MCP servers: `bazaar` (hosted, your real account) and `bazaar-dev` (the test copy, `npx @bzr/bazaar-cli mcp --dev`) |
| `plugins/bazaar/skills/` | `bazaar` is the entry point and hands off to `bazaar-connect`, `-scope`, `-design`, `-build` (with the starter app in `template/`), `-deploy`, `-console` and `-debug` |
| `plugins/bazaar/hooks/` | Tells the skills whether the session runs on your own computer |

To try a change without installing: `claude --plugin-dir plugins/bazaar`. To check the manifests: `claude plugin validate .` and `claude plugin validate plugins/bazaar`.
