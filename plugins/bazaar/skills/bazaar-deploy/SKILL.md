---
name: bazaar-deploy
description: Use when a Bazaar project (a folder with bazaar.json) should go online, such as "put it online", "publish it", "deploy", "update the live site", "undo the last update" or "give me a link people can open", or when a Bazaar app's live site needs setting up again, a nicer address or moving to Bazaar hosting. Not for deploying projects that have no bazaar.json.
---

# Putting a Bazaar app online

## Overview

The app is only static files, and **Bazaar hosts them itself**: every app has its own address (`https://<app name>-<5 characters>.bzr-apps.dev`), with HTTPS, and publishing is one command. Bazaar already accepts logins from that address for apps created without another one. **This is the default.** Use another host only when the user asks for one, wants their own domain, or the app is already on one: [references/other-hosts.md](references/other-hosts.md) (surge.sh, own domain, others) or [references/github-pages.md](references/github-pages.md).

Nothing public happens without the user's yes. **Publishing a site, registering the app or a live address with Bazaar, and creating a GitHub repo or pushing all need an explicit yes in this conversation.** Ask first, then stop and wait. Only a clear go-ahead counts ("yes", "go ahead", "publish it"). "Hmm", "let me think", "maybe" or a question back mean **no for now**: say nothing has been published, repeat in a line what would become public, and that they can come back with "go ahead".

Talk in plain language. Make the technical calls yourself and say each in one line. With a clearly technical user, skip the explanations.

**A hand-off note from the `bazaar` skill** (in this skill's args) that asks you to end with an offer, such as switching to the user's real Bazaar account because this session looks remote: end the reply that finishes your turn with that offer, in one line, even when you also asked a question.

## Two ways to publish

Look at the tools you have and pick one before the checks:

- **You have `apps_deploy`** (on the real Bazaar, not the test copy): use it. It publishes with the Bazaar tools' own connection: no second login, no Node.js 24, and it works from a cloud session. Below, this is **the tool way**.
- **You don't** (the server doesn't offer it yet, or the Bazaar tools aren't connected): use the command-line tool. Below, this is **the `bzr` way**. Don't mention the missing tool to the user, and don't wait for it.

Go from the tool way to the `bzr` way also when the site is over 200 MB, or this computer has no `tar` or `curl`. Both need this computer to reach `api.bzr.dev`: if it can't, switching doesn't help (see "When you can't publish from here").

Rolling back, unpublishing, single-page mode and choosing an address have no Bazaar tool: use `bzr`. Where it can't run or log in, the user can roll back and choose an address in the app's settings on https://cloud.bzr.dev; the other two need `bzr` on their own computer.

### The command-line tool

Bazaar's command-line tool is written `bzr` below. Run it as `npx -y @bzr/bazaar-cli <command>`; nothing to install, but it needs Node.js 24 or newer. (A plain `bzr` on the computer may be an unrelated program: always use the `npx` form.) Its output is JSON when you run it.

It has **its own login**, separate from the Bazaar tools' connection, and it can only see and manage the user's apps, not their data.

## 0. Check, without changing anything

1. **Is it a Bazaar app?** Read `bazaar.json`. If it's missing, this skill doesn't apply.
   - `appId` set: the app is registered with Bazaar. Carry on.
   - `appId` empty and `devMode` is `"local"` with `built: true`: it was only ever tested on the **local test copy**. This is a **first deploy from local mode**: see "From the local test copy" below, then carry on.
   - `appId` empty otherwise: the app isn't built yet, so go to `bazaar:bazaar-build` first.
2. **Where does it go?**
   - `host` is `"bazaar"`, or `siteUrl` ends in `.bzr-apps.dev/`: already on Bazaar, see "Already online".
   - `host` is `"surge"` or another host, or `siteUrl` ends in `.surge.sh/`: [references/other-hosts.md](references/other-hosts.md), which includes the move to Bazaar.
   - `host` is `"github-pages"`, or a non-empty `pagesUrl` (older projects) and no `host`: [references/github-pages.md](references/github-pages.md).
   - Not deployed yet: **Bazaar**, unless the user asked for another host or their own domain.
3. **Builds?** `package.json` has a `build` script and `vite.config.ts` has `base: process.env.BASE_PATH ?? "/"` (Bazaar serves at the root, so the base is `/`; fix a hard-coded base). If `node_modules/` is missing, you'll run `npm ci` (or `npm install` without a `package-lock.json`) after the yes.
4. **Logged in?** The tool way: `bazaar_whoami` shows the user; name the account in one line, and skip `bzr whoami`. The `bzr` way: run `bzr whoami`.
   - It prints the user: name the account in one line. If the Bazaar tools are connected too, `bazaar_whoami` must show the same id; if not, say so and ask which account to use.
   - Exit code 4, "Not logged in": say in one line that publishing needs their OK on a Bazaar page once, then run `bzr login` **in the background**. It opens Bazaar's page in their browser and prints the same link: show them the link in your reply too, and ask them to press Allow (all apps, or at least this one). The page waits about 5 minutes; the command ends with "Logged in to …". **Never ask for a password or token.**
   - `npx` can't reach the internet, or Node.js is older than 24: see "When you can't publish from here".
5. **`appId` set: is it theirs?** The tool way: `apps_get` finds only apps they manage. The `bzr` way: `bzr apps get <appId>` must show `redirectUris`. Only a name and URL means this account doesn't manage the app; "App does not exist" means a wrong id, or a login that was allowed only some of their apps. Sort that out before asking to publish.

## 1. Ask once, then stop

Say in one message:
- what will happen: the app gets built here and published on Bazaar at its own address. Existing app: give the address, `siteUrl` from `apps_get` (the tool way) or `https://<site.slug>.bzr-apps.dev/` from `bzr apps get`. New app: it looks like `https://<app-name>-ab3cd.bzr-apps.dev/`, and you'll give them the exact one.
- **what becomes public:** the website is public on the internet. Anyone with the link can open it, but they must log in to Bazaar to see any data, and they only see what has been shared with them. Only the built site is uploaded: not the source folder, not `docs/` (the brief and mockups stay on this computer). In an owner-operated app, the built site contains the owner's Bazaar user id (an id, not a password).
- one question: **"Shall I go ahead?"**

Then **stop and wait**. Don't build, publish, create or register anything in this reply.

## 2. After the yes

Say each step in one line as you go. Run each command on its own, not chained with `&&`: a permission setting may allow one and refuse another. If a command is refused, do that step another way, or give the user the command to run (in Claude Code or Codex they can type `!` in front of it in this chat box).

1. **From the local test copy only:** do the steps under "From the local test copy" first. They create the real app, whose id the build needs.
2. **Build.** `npm ci` if `node_modules/` is missing, then `npm run build` (without `BASE_PATH` set). If the build fails, explain it in plain words, fix it and build again.
3. **Publish.** The new version goes live only once everything is uploaded, so a failed upload changes nothing. Either way the result has `url`, **the site's real address**: the site URL is that plus a final `/`.
   - **The tool way:** call `apps_deploy` with the `appId`, only now that the build is done. It returns a command with an upload link that works once, for 10 minutes: run it with the path of `dist` in place of `DIST`. It worked only if it prints JSON with `url`; a `message` instead says what's wrong, and the link can be used again after fixing that. "Invalid or expired" or "was used": call `apps_deploy` again. Treat the link like a password: don't save it or repeat it in your reply. (If the tool asks for a `dir`, it runs on this computer: pass the absolute path of `dist`, and there's no command to run.)
   - **The `bzr` way:** `bzr apps deploy <appId> ./dist`.
   - "Not logged in" (`bzr`): the login lapsed. Log in again as in the checks, then publish again.
   - "A file can be at most 10 MB" or "at most 2000 files": find what's too big in `dist/` and shrink or leave it out.
   - Out of storage: the site counts against the app owner's storage. Say so; `bazaar_whoami` shows how much is used.
4. **Make sure Bazaar knows the address.** From `apps_get` or `bzr apps get <appId>`: `url` and one of `redirectUris` must be the site URL (a missing final `/` is fine). Not so for an app created with a localhost address: `apps_update` with `url` and `addRedirectUris`, or `bzr apps update <appId> --url <site URL> --add-redirect-uri <site URL>`. This keeps `http://localhost:<devPort>`, so local testing still works. `url` matters because share links send people there.
5. **Save it locally.** In `bazaar.json` set `"host": "bazaar"` and `"siteUrl": "<site URL>"`.
6. **Check the site.** `curl -s -o /dev/null -w '%{http_code}' <site URL>` should print `200`.
7. **Hand over.** Give the link and ask the user to **open it and log in** to check that login works on the live site. Summarize in plain words:
   - the site is public, the data stays behind Bazaar login, and share links point there
   - updating it later: you build and publish again when they say so (the live site doesn't change by itself), and an update can be undone
   - optional: a nicer address (below); better before they share the link than after.

**Check the address before using it.** A real one is `https://<slug>.bzr-apps.dev`, without a port. Servers without `apps_deploy` show a wrong `siteUrl` in the Bazaar tools (`http://` and `:3377`): never register it, save it or give it to the user. There, take the address only from `bzr` output.

### Paths and missing pages

New apps are served as single-page apps: a path without a file shows `index.html`, so client-side routes work. For a site with separate pages that should give real "not found" answers (and its own `404.html`), run `bzr apps update <appId> --no-spa`.

### A nicer address

`bzr apps update <appId> --slug <name>` changes the address to `https://<name>.bzr-apps.dev`: 3 to 30 lowercase letters, digits and hyphens. Ask first when the app is already online: **the old address stops working**, so links people have (not their data) break, and they log in once at the new one. It moves the app's `url` and redirect URI along; update `siteUrl` in `bazaar.json`. "This slug is taken": suggest another. If Bazaar says this account may not choose one, pass that on; the generated address keeps working.

## From the local test copy (`devMode: "local"`, empty `appId`)

The app so far lives only on the test copy, a pretend Bazaar on this computer. Its test id (`local-…`) sits in `.env.development.local`, which only the local dev server reads; a production build never does. The live site needs a **real** Bazaar app. Don't use the test copy's tools (`bazaar-dev`, described "Test copy (local mock)") for any of this.

- **Owner-operated app** (the brief or the code uses `OWNER_ID`): on the test copy, the owner is the test "you". The live site needs the user's real Bazaar id instead: the id from `bazaar_whoami` or `bzr whoami`.
- **In the question also say:**
  - you'll register the app on their real Bazaar account (so far it only exists on the test copy)
  - the test people and test data don't come along: the live app starts empty
  - on the live site everyone logs in with a real Bazaar account, and real people get in by being invited (a grant or a share link), not as the test people
- **After the yes**, before building:
  1. The tool way: `apps_create` with only `name` (and `orgId` for an organization's app); check that the `url` it returns is a real address, as above. The `bzr` way: `bzr apps create --name "<app name>"`, with **no** `--url`: the app then gets its own site address, already registered for login. (For an app owned by an organization, add `--org <id>`; ids are in `bzr whoami`.)
  2. Add `http://localhost:<devPort>` as a redirect URI (`apps_update` with `addRedirectUris`, or `bzr apps update <id> --add-redirect-uri http://localhost:<devPort>`), so it can also be tried from this computer.
  3. Write the real id to `bazaar.json` `appId` right away (the build reads it from there, and a retry must not create a second app). Never write a `local-…` id there. Leave `devMode: "local"` and `.env.development.local` as they are, so the test copy keeps working.
  4. Owner-operated: in `src/config.ts`, set `export const OWNER_ID: string = import.meta.env.VITE_OWNER_ID || "<real user id>";` (create the file if needed and make the code import `OWNER_ID` from it). The test copy keeps its test owner; the live site uses the real one.
  5. If the project is a git repo, check `git status --short` never lists `.env.development.local` or `.bazaar-dev/`; if it does, add them to `.gitignore`.
- **In the hand-over**, repeat in a line that the live app starts empty and that people join by invite. Owner-operated: offer to redo the owner's setup on the live app (groups, grants, starting data) with the console tools, after a yes; that needs the Bazaar tools connected (`bazaar:bazaar-connect`).

## Already online on Bazaar

- **Update:** say what changed, ask "Shall I publish the update?", and after the yes build, publish as in step 3 above, and check it answers `200`. It shows within about a minute.
- **Undo an update:** `bzr apps get <appId>` lists `site.deploys` with their dates; `site.deployId` is the one being served. After a yes, `bzr apps rollback <appId> <deploy id>` serves an earlier one again. Bazaar keeps the last few. This changes the site, not the data.
- **Take it offline:** `bzr apps unpublish <appId> --yes` deletes every published version and keeps the address and the data. Ask first, and say it can't be undone except by publishing again.
- **Login fails on the live site:** check with `apps_get` or `bzr apps get` that the site URL is among the redirect URIs and is the `url`; fix as in step 4 after a yes, or use `bazaar:bazaar-debug`.

## When you can't publish from here

- **Node.js older than 24** (the `bzr` way): ask them to install the current version from https://nodejs.org, then continue.
- **A cloud session** (Claude or Codex running on another machine): the tool way works there, if the session's network settings allow `api.bzr.dev`; when the upload is refused by the network, ask the user to allow that host. The `bzr` way doesn't: `bzr login` has to come back to a page on the machine it runs on, so the user's browser can't finish it. Say so plainly and offer: publish from a session on their own computer (commit and push the project first, so it's there), or GitHub Pages, which publishes from a push.
- **No network for the command:** on their own computer, give the user the exact commands to run themselves: `npx -y @bzr/bazaar-cli login`, then `npx -y @bzr/bazaar-cli apps deploy <appId> ./dist`.

Don't look for a way around: no copying of tokens or credentials files, no writing the site's files out in a tool call, and no uploading through other tools.

## Red flags: stop

| Thought | Reality |
|---|---|
| "They asked to put it online, that's consent" | The request isn't a yes to publishing. Say what becomes public, ask, and wait. |
| "'Hmm, let me think' / 'maybe' / 'sounds ok?'" | That isn't a yes. Nothing gets built for publishing, published, registered or created. |
| "surge or GitHub Pages is the usual place" | Bazaar hosts its own apps. Another host only when they ask, want their own domain, or already use one. |
| "The tools are connected, so I'm logged in to publish" | Only with `apps_deploy`. The command-line tool has its own login: check `bzr whoami`. |
| "There's no `apps_deploy`, so I can't publish" | Use `bzr apps deploy`. |
| "The upload command ran, so it's live" | Only if it printed JSON with `url`. |
| "The app's `siteUrl` from the tools is the address" | Only if it's `https://` without a port. |
| "Published, done" | An app created with a localhost address also needs `--url` and `--add-redirect-uri`, or login fails and share links point at localhost. |
| "I'll register the real Bazaar app now, the deploy needs it anyway" | Local mode: creating it waits for the yes, like publishing. |
| "The `local-…` id works, put it in `appId`" | That id exists only on this computer. `appId` gets the id of the real app you create. |
| "The test people will be on the live site" | Test people and data stay on the test copy. Say so; real people join by invite. |
| "Moving hosts loses their data" | The data is in Bazaar. People log in again once at the new address. |
