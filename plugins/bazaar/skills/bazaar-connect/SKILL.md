---
name: bazaar-connect
description: Use when Bazaar isn't connected yet, a Bazaar tool says the connection is missing or expired, the Bazaar tools are missing or ask for authentication, the user asks to connect or log in to Bazaar, connects as the wrong account, or offers to paste a token or password in chat.
---

# Connecting to Bazaar

The Bazaar tools come from Bazaar's own server, `https://api.bzr.dev/mcp`. The user connects once: their browser opens a Bazaar page, they log in and press **Allow**. **No password or token ever goes through the chat**, and you can't press Allow for them.

Scope and design need no connection, nor does building on the local test copy. If you came here from one of those, say how to connect and carry on with their first question instead of waiting.

## Connect

1. Check first: `bazaar_whoami`. If it answers, say "You're connected to Bazaar as <name>" and go back to what the user was doing.
2. Otherwise, start it the way this app does it. If you have a tool for it (a `bazaar` authenticate tool, or `bazaar_connect`), call it and show the user the link it returns as normal reply text. If not, tell the user the one step for their app:

   | App | What they do |
   |---|---|
   | Claude Code (command line) | type `/mcp`, pick **bazaar**, then **Authenticate** |
   | Claude desktop app, claude.ai | Settings, then Connectors: find **Bazaar** and press **Connect**. Not there: add a custom connector with the address `https://api.bzr.dev/mcp` |
   | Codex | run `codex mcp login bazaar` in a terminal (in the chat box: `! codex mcp login bazaar`), then start a new session if the tools don't appear |

3. Say what the page asks: to see and manage their apps, and those apps' data and sharing. They can allow all apps or only some.
4. When they say they're done, call `bazaar_whoami` and confirm who they're connected as.

The connection can be ended anytime on cloud.bzr.dev under **Account → Connected tools**. It also ends when it's unused for a while; then connect again the same way.

`bazaar-dev` (the test copy) needs no connection. Its `bazaar_whoami` shows a test person, not the real account.

**Publishing has its own login.** Putting an app online uses Bazaar's command-line tool, which asks once for its own Allow; `bazaar:bazaar-deploy` handles it when it gets there. Being connected here doesn't cover it, and it isn't needed before.

## A token or password pasted in chat, or offered

Don't use it. Don't pass it to any tool, repeat it, save it, or ask for it. No Bazaar tool takes one.

> Please don't send passwords or tokens here: the chat is kept, and they work like a key to your account. You only need to press Allow on Bazaar's page. Since this one has been shared, treat it as exposed: on cloud.bzr.dev, end it under Account → Connected tools (or log out, if you copied it from the browser).

Then follow **Connect**.

## When it doesn't work

| Problem | What to do |
|---|---|
| No Bazaar tools at all | The plugin was just installed: restart the app or start a new session. Still none: see the table above for adding the server. |
| "resource … does not match", or "issuer does not match" | The server was added as `https://cloud.bzr.dev/mcp`, which sends logins to `api.bzr.dev`. Use `https://api.bzr.dev/mcp`. |
| No browser window opened | Show the link again; they can copy it into the browser's address bar. |
| The browser can't open a `127.0.0.1` or `localhost` page after Allow | Claude or Codex runs on another machine than the browser. Connect from the app on their own computer, or in claude.ai through Connectors. |
| "Your account is on <server>" | Their account lives on another Bazaar server: the connection must use the address that message names, instead of `https://api.bzr.dev/mcp`. |
| An app is missing, or "App does not exist" | They allowed only some apps. Under Account → Connected tools they can add it. |
| Connected as the wrong person | Disconnect in the same place they connected, log out of cloud.bzr.dev in the browser, and connect again. |
| A company or cloud network blocks `api.bzr.dev` | Say so; whoever manages that network or environment has to allow it. |

Never read or edit credentials files (`~/.config/bazaar/`, or the app's own), and never suggest creating one by hand.
