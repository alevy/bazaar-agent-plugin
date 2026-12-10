---
name: bazaar
description: Use when the user wants to build, make or create an app, web app, website or small tool ("I want to build an app", "make me a little app for…", "an RSVP page for our event"); mentions Bazaar, bzr.dev or "my Bazaar app"; or talks about "my app" (people can't log in to it, something doesn't show up, changing it, publishing it, its data or who has access).
---

# Bazaar: start here

## Overview

A Bazaar app is a static website. Bazaar handles logging people in and storing each person's data, so there's no server to run. The work goes in stages, each with its own skill. **This skill only works out where the user is and hands off to the right stage.** It never writes app code and never creates a Bazaar app itself.

Talk in plain language; the user may not be a developer. Make the technical calls yourself and state each in one line. Skip the explanations for someone clearly technical. Terms: [glossary](references/glossary.md).

## 1. Check the connection first

The first time Bazaar comes up in a conversation, `bazaar_whoami` is your **first tool call** (load its schema first if it's deferred). Don't run `ls`, read `bazaar.json` or other files, ask about the idea, or plan until it has returned.

- Connected: say "You're connected to Bazaar as <name>." and go on.
- Not connected, expired, or waiting for a token: **REQUIRED SUB-SKILL:** use `bazaar-connect` now. Once its link is shown and its waiting is over, carry on to step 2 even if the user hasn't pasted the token yet: scope and design don't need the connection, and later stages check again.

## 2. Work out the project state

Look at the current folder (`ls`, then read `bazaar.json` if present):

| State | How to tell | Usual next stage |
|---|---|---|
| No project | empty or unrelated folder; no `bazaar.json`, no app code | `bazaar-scope` |
| Repo without `bazaar.json` | app files or a git repo, but no `bazaar.json` | `bazaar-scope` if there's no `docs/brief.md`; `bazaar-design` if there's a brief but no `docs/design/`; else `bazaar-build` |
| `bazaar.json` without `appId` | `appId` is empty or missing | `bazaar-build` |
| Built, not deployed | `appId` set, `pagesUrl` empty | `bazaar-build` to keep changing it, `bazaar-deploy` to put it online |
| Deployed | `appId` and `pagesUrl` both set | depends on the request (below) |

## 3. Let the request decide

What the user asks for beats the table:

| The user says… | Stage |
|---|---|
| a new idea: "I want to make…", "an app so people can…" | `bazaar-scope` |
| "how should it look", choosing a style or mockups | `bazaar-design` |
| "add a feature", "change how it works", "run it" | `bazaar-build` |
| "put it online", "publish", "share the website" | `bazaar-deploy` |
| something's broken: "can't log in", "doesn't show up", an error | `bazaar-debug` |
| the app's data or access: add, export or delete records, give or remove access, share links | `bazaar-console` |

## 4. Hand off

Say in one line which stage you're starting and why ("You already have a live app, so let's find out why login fails."). Then invoke that skill (`bazaar:<stage>`).

If that skill isn't available, do its first step yourself:

- **`bazaar-scope`**: ask what the app is for and who will use it, one question at a time. No code, no `apps_create` yet.
- **`bazaar-design`**: read `docs/brief.md` and propose two or three looks for the key screens.
- **`bazaar-build`**: read `docs/brief.md` and `docs/design/`, then start from the starter template.
- **`bazaar-deploy`**: check the GitHub login (`bazaar-connect` covers it) and ask before creating any repo.
- **`bazaar-console`**: read `appId` from `bazaar.json` (or `apps_list`), then look at the data with `collections_list`.
- **`bazaar-debug`**: read `bazaar.json` first, then call `apps_get` with its `appId` (not `apps_list`: `apps_get` checks that exact app and shows all its settings), and compare the app's redirect URIs with `pagesUrl` and `http://localhost:<devPort>`. A login failure on the live site is most often a missing or mistyped Pages URL in the redirect URIs.

## Rules for every stage

- Act only as the signed-in user, on apps `apps_list` returns. Never imply you can see other people's private data.
- Apps are static: no custom backend or server code. Sharing goes only through Bazaar permissions, share links, groups, or team and org data.
- Summarize every grant or share link you create in plain words.
- Ask for a yes before anything public: creating a GitHub repo, pushing, or turning on Pages.
- Tokens go only through the `bazaar_connect` page, never the chat.
- Cloud sessions are best-effort; v1 is made for the Claude desktop app and Claude Code on the user's own computer.

## References

- [references/sdk.md](references/sdk.md): rules for every Bazaar app and the `@bzr/bazaar` SDK cheat sheet.
- [references/sharing-patterns.md](references/sharing-patterns.md): who-sees-what patterns and how to build each.
- [references/glossary.md](references/glossary.md): plain-language terms for non-developers.
