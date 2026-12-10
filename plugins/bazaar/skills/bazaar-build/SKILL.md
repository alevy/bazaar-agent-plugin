---
name: bazaar-build
description: Use when a Bazaar project (a folder with bazaar.json, or a docs/brief.md written by bazaar-scope) needs its app code written, changed or run locally; when the bazaar or bazaar-design skill hands off to building; or when the user says "build it", "add a feature" or "run it" in such a folder. When the user only wants to carry on ("let's keep going") without naming a stage, the bazaar skill picks the stage first. Not for projects with neither a bazaar.json nor a Bazaar brief.
---

# Building a Bazaar app

## Overview

Turn `docs/brief.md` and `docs/design/style.md` into a working static app on the starter template, register it with Bazaar, build it, start it locally, and tell the user exactly who the app lets see what. **The brief decides what gets built; sharing uses exactly the mechanisms it names.**

Speak plainly; the user may not be a developer. Make the technical calls yourself and state each in one line ("I'm registering the app with Bazaar so login works on your computer"). Don't ask questions the brief already answers. Skip explanations for someone clearly technical.

Run shell commands one at a time (no `&&` chains or `cat` of many files: use the Read tool to read files), so one refused command doesn't take others down with it.

## 0. Before you start

1. Read `docs/brief.md`, `docs/design/style.md` (and the mockups it lists, if any), and `bazaar.json`.
   - No brief, no `bazaar.json`, and the user hasn't mentioned Bazaar: it isn't a Bazaar project. Stop using this skill and help with their project as it is; don't call any Bazaar tool.
   - No brief and no `bazaar.json`, but the user wants a Bazaar app: not ready to build. Say so in one line and hand off to `bazaar:bazaar-scope`.
   - Brief, `look-*.html` mockups in `docs/design/mockups/`, but no `docs/design/style.md`: the user hasn't picked a look yet. Hand back to `bazaar:bazaar-design` to ask which one; don't build.
   - Brief and no design at all: build with the template's plain style and say so in one line.
2. Read [../bazaar/references/sdk.md](../bazaar/references/sdk.md) and [../bazaar/references/sharing-patterns.md](../bazaar/references/sharing-patterns.md) in full before writing code. They are the source of truth for SDK calls; don't guess method names.
3. Call `bazaar_whoami`. Not connected: **REQUIRED SUB-SKILL** `bazaar:bazaar-connect`, then continue. Keep the user id: owner-operated apps need it.

## 1. Project files

- **No `package.json`, or a placeholder one without `@bzr/bazaar` in its dependencies:** copy this skill's `template/` folder (next to this file) into the project with `cp -rn <this skill's directory>/template/. .`, run on its own. `-n` never overwrites, so `docs/`, `bazaar.json` and `README.md` stay. It adds `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `src/`, `.gitignore`. A placeholder `package.json`, `index.html` or `src/main.ts` that was already there: copy the template's version over it explicitly. If `cp` isn't allowed, recreate each template file with Read + Write, keeping its pinned versions (skip `package-lock.json`; `npm install` writes one). That's an internal detail; don't report it to the user.
- **An existing Bazaar app:** change it in place.
- Keep `src/bazaar.ts`: it sets `bazaarUri` explicitly (from `VITE_BAZAAR_URI`, else `https://cloud.bzr.dev`). Never remove that, or the dev server talks to a mock nobody started.
- Set the app name in `package.json` (`name`, lowercase with dashes) and `index.html` `<title>`.
- Replace the template's demo `src/main.ts` (notes + "share all my notes" link) entirely; don't keep its link unless the brief asks for links.
- **Then run `npm install` right away, as its own command**, so the SDK's `.d.ts` files are there while you write code. Do this even if `cp`, `ls` or another command was refused: refusals are per command (a session may allow only `npm`, `git` and a few others), so a refused `cp` says nothing about `npm`.

## 2. Register the app with Bazaar

If `bazaar.json` has an empty `appId`:

- Call `apps_create` with `name` = the brief's app name (its title without ": brief"), `url` = `http://localhost:5173`, `redirectUris` = `["http://localhost:5173"]`.
- Write the returned id into `bazaar.json` as `appId` (keep `devPort` and `pagesUrl`).
- Tell the user in one line: the app is registered under their Bazaar account; for now it only accepts logins from their own computer, and publishing adds the real address later.

If `appId` is set, call `apps_get` and check `http://localhost:5173` is a redirect URI; add it with `apps_update` if missing.

## 3. Write the app

Implement **every screen in the brief's Screens section**, in the look from `style.md` (its CSS variables, type, spacing and components, in `src/style.css`). Plain TypeScript and DOM like the template, or whatever the existing app uses; no UI framework unless the app already has one. Split into a few files (`src/main.ts`, one file per screen or per collection) rather than one huge file.

**Sharing: every row of the brief's "Sharing actions → mechanism" table becomes working code with exactly that mechanism** (pattern numbers refer to sharing-patterns.md):

| Brief says | Code must have |
|---|---|
| Share with a person (2) | Find the person with `bzr.social.getUser({ handle })` (or `bzr.social.openPopup`); `bzr.permissions.create` with `GranteeType.USER` and a `filter` scoped to the one thing, on **each** collection involved (a list and its items = two grants); store the permission ids; Remove calls `bzr.permissions.delete` on all of them. `TeamDoesNotExist` = "no Bazaar user with that handle". |
| View vs edit | View = READ. Edit = READ + UPDATE, plus INSERT and DELETE on child items. Switching = create the new grants, then delete the old. |
| Share link (3) | `bzr.permissions.links.create` per collection, small `limit`, description <= 30 chars, a Turn off button (`links.delete`). In a context, show `<bazaarUri>/l/<link.id>`, not `link.url`. |
| Group / household (4) | `bzr.permissions.groups.create` (needs >= 1 member), `addMember`, `removeMember` (not the last member: delete the group), `GranteeType.GROUP` grants with filters. Group grants are invisible to `granted.list`, so also give each member the pointer the brief names (e.g. a USER READ grant on a `memberships` doc holding the owner id), and delete it on removal. |
| Shared with me (5) | `bzr.permissions.granted.list` (and `granted.subscribe` for live updates), plus the pointer docs for groups; read and **write** the owner's data through `bzr.createContext({ ownerId })`, never `bzr.collection`, which is your own database. Show who shared it and view/edit; Leave = `granted.delete`. Handle `NoPermission` when access is revoked, and treat `CollectionDoesNotExist` as empty (e.g. a shared list whose owner never added an item). |
| Anyone can submit (6) | `GranteeType.ANY` INSERT only, filtered so submitters can't forge the author (`{ submittedBy: "$user" }`); no READ unless the brief says. |
| Owner-operated (7) | See section 4. No admin screens. |

Every share screen says in plain words who can do what ("Sam can edit Groceries") next to a Remove button.

**Create collections up front.** Only a database's owner can create a collection in it; anyone else writing into a missing one (a friend adding the first item to a list you shared before you added any) gets `CollectionDoesNotExist`. So on every login, before anything else, the app calls `bzr.collections.list()` and `bzr.collections.create(name)` for each missing collection that the signed-in user keeps in their **own** database, and ignores an `AlreadyExists` error from `create` (two tabs logging in at once can race). Then every user's own database has them before anyone writes into it. In an owner-operated app, members don't create the owner's collections: those live in the owner's database and are created by the owner's own login (section 4). Reads of someone else's data still treat `CollectionDoesNotExist` as empty.

**Hard rules:**
- **No `as unknown as`, `as any` or `as never` anywhere in `src/`**, and above all never around SDK results or arguments: SDK calls are typed. A cast hides a wrong call (`getUser({ id })` instead of `getUser({ userId })` compiles and silently returns nothing). When unsure of a shape, read the `.d.ts` files in `node_modules/@bzr/bazaar` after `npm install`, and let `npm run build` (tsc) catch mistakes.
- Static app only. **Never add a server, API route, serverless function** (`api/`, `server/`, `functions/`), proxy, cron or webhook, and no `fetch` to any service other than Bazaar's SDK.
- **No `.env` secrets.** `.env.local` may only hold `VITE_BAZAAR_URI`. The `appId` is public by design and lives in `bazaar.json`.
- **Never grant `GranteeType.ANY`** unless the brief's sharing table says so.
- Errors shown to people are plain sentences, never `e.message`.
- Only the signed-in user's data and what others granted them; don't build "see everyone's data" screens.

## 4. Owner-operated apps

When the brief has "Owner tasks handled in Claude" (pattern 7):

- **No screens for the owner's chores** (creating experiments, adding records, closing, exporting). The owner asks you; you use the Bazaar console tools.
- Put the owner's user id (from `bazaar_whoami`) in `src/config.ts` as `OWNER_ID`, and read the owner's data with `bzr.createContext({ ownerId: OWNER_ID })`. Writes visitors may make (e.g. their labels) also go through that context, with the brief's `$user` filter field set to the signed-in user's id (`(await bzr.social.getUser()).id`).
- **Collections:** the general rule in section 3 (create missing collections on login) covers the owner too; members can't create them in the owner's database. So the final reply asks the owner to open the app once before inviting people (e.g. `labels` exists only after that). Collections you seed with `collection_insert_many` already exist. Don't create an empty collection by inserting a placeholder document.
- When a visitor gets `NoPermission`, show a plain screen: "You're not in <group> yet. Send <owner> your Bazaar id: <id>" with a Copy button, so the owner can ask you to add them.
- **Set up access with the tools now**, as the brief's sharing table says:
  - group: `groups_create` with the members the brief names; if it names no user ids yet, create it with the owner as the first member (Bazaar rejects empty groups) and say how to add people: the console tools need user ids, not handles, so each person opens the app and sends the owner the id it shows them.
  - grants: `permissions_grant` for each row (e.g. `group` READ on the owner's collections; the filtered INSERT/READ/UPDATE grant on submissions).
- **Seeding and other owner data go through `collection_insert_many`** (and `collection_update`, `collection_query`), never app code, a seed script or an in-app form. Ask only for what you can't infer; "experiment 1 with PRs 101, 102, 103" is enough to fill sensible fields and say what you filled in.

## 5. Install and build

Run `npm install` (if not done in section 1), then `npm run build`, each as its own command. **A refused command doesn't mean the shell is off**: always try `npm install` and `npm run build` themselves, and never tell the user you couldn't build without having run them. Read the errors and fix them, and re-run until the build passes. Don't hand over an app that doesn't build. If `npm install` can't reach the network, say so plainly and stop there.

## 6. Run it

Start the dev server with the Bash tool's background option: `npm run dev` with `run_in_background: true`. Never run it in the foreground; it doesn't end. Check its output once for the `localhost:5173` line. If the command is refused or fails (port already in use usually means an older dev server is still running), don't retry in other ways: say in one plain line that you couldn't start it from here, and offer a way that needs no terminal: in the Claude desktop app they can type `! npm run dev` in this chat box (the `!` runs it on their computer); or they can ask you to try again and approve the command when asked; or a technical helper can run `npm run dev` in this folder. Don't explain sandboxes, permission modes or how the session was launched.

Then tell the user: open **http://localhost:5173** and log in with their Bazaar account. Login only works at that exact address. The app uses their real Bazaar data, the same data the console tools see.

## 7. Final reply

In plain language, in this order:

1. **What's built:** the screens, one line each.
2. **Who can see what:** list **every permission or link the app's code can create**, one line each, e.g. "Share with a person: they can view (or edit) that one list and its items; you can remove them anytime." Include links (who can open them, how many times), groups, pointer grants, and any grant you made with a tool. Say "Nothing is public" when nothing is granted to everyone. If an action only looks like it removes access (e.g. leaving a household share only hides it on this device, because group grants have no granted entry to delete), say so.
3. **How to try it:** open http://localhost:5173 and log in. To test sharing, use a **second Bazaar account in a private window** (or another browser): share from the first account and check it appears for the second under "Shared with me" (or, for an owner-operated app, that the second account can do what the brief says once added).
4. **Next:** changes, or putting it online (`bazaar:bazaar-deploy`).

## Common mistakes

| Mistake | Instead |
|---|---|
| A Share button that only saves a name in your own collection | `bzr.permissions.create` (or the brief's mechanism), with Remove |
| Sharing a list but not its items | One grant per collection, same scope |
| Reading or writing shared data with `bzr.collection` | `createContext({ ownerId })` |
| No "Shared with me" view, or relying on `granted.list` for group shares | `granted.list` + pointer docs |
| `ANY` READ "so it works for everyone" | Only what the brief's table says |
| An admin screen or seed script for an owner-operated app | Console tools (`collection_insert_many`, `permissions_grant`) |
| `npm run dev` in the foreground | Background; if refused, offer `! npm run dev` in the chat box, approving a retry, or a helper |
| `as unknown as` around SDK calls | Typed calls; read the `.d.ts`; let tsc check |
| A collection created only by the first write | Create all collections on login |
| Ending without listing the grants | Section 7, item 2, every time |
