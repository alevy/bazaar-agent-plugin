# Bazaar plugin for Claude

This plugin lets Claude build and manage your [Bazaar](https://bzr.dev) apps for you: create and configure apps, read and edit their data, and share them with other people, all by asking in plain language. The workflow skills that guide Claude through whole tasks are coming; for now the plugin gives Claude the tools.

## Install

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

The plugin needs [Node.js](https://nodejs.org) 20 or newer installed on your computer.

## Connecting your Bazaar account

The first time you want Claude to work with Bazaar, ask it to connect (or have it run `bazaar_connect`). Claude opens a page in your web browser on your own computer and also gives you the page's address in the chat, in case the browser didn't open (for example over SSH: open the address on the machine running Claude, or forward the port). The address is not a secret; it only shows a form, and it stops working after 5 minutes or once you've used it.

Follow the instructions on that page and paste your Bazaar token into it, then tell Claude you're done; Claude checks the connection and confirms who you're connected as. Never paste your token into the chat. Claude does not see it, and it is saved only in a private file on your computer (`~/.config/bazaar-mcp/credentials.json`). If the page times out, or Bazaar doesn't accept the token, Claude says so and opens a fresh page. If the connection later expires, ask Claude to connect again.

## Limitation: cloud sessions

The plugin runs on your own computer and opens a page in your own browser, so it works in the desktop app and the command line. It does not work in cloud sessions (Claude running on a remote machine), because there is no browser there for the connect page.

## Development

The code is in `plugins/bazaar/mcp`.

```
cd plugins/bazaar/mcp
npm install
npm test        # run the tests
npm run build   # bundle src/main.ts into dist/server.js
```

`dist/server.js` is committed on purpose: plugins do not run `npm install`, so the bundle must ship ready to run. Rebuild and commit it after changing the source.
