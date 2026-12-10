---
name: bazaar-deploy
description: Use when a Bazaar project (a folder with bazaar.json) should go online, such as "put it online", "publish it", "deploy" or "give me a link people can open", or when a Bazaar app's GitHub Pages site needs setting up again. Not for deploying projects that have no bazaar.json.
---

# Putting a Bazaar app online

## Overview

The app goes on **GitHub Pages**, built by a GitHub Actions workflow. Bazaar keeps the data, so the website itself is only static files.

Nothing public happens without the user's yes. **Creating the GitHub repo, pushing and turning on Pages all need an explicit yes in this conversation.** Ask first, then stop and wait. Only a clear go-ahead counts ("yes", "go ahead", "public is fine"). "Hmm", "let me think", "maybe" or a question back mean **no for now**.

Talk in plain language. Make the technical calls yourself and say each in one line. With a clearly technical user, skip the explanations.

**A hand-off note from the `bazaar` skill** (in this skill's args) that asks you to end with an offer, such as switching to the user's real Bazaar account because this session looks remote: end the reply that finishes your turn with that offer, in one line, even when you also asked a question.

## 0. Check, without changing anything

1. **Is it a Bazaar app?** Read `bazaar.json`. If it's missing, this skill doesn't apply.
   - `appId` set: the app is registered with Bazaar. Carry on.
   - `appId` empty and `devMode` is `"local"` with `built: true`: it was only ever tested on the **local test copy**. This is a **first deploy from local mode**: see "From the local test copy" below, then carry on.
   - `appId` empty otherwise: the app isn't built yet, so go to `bazaar:bazaar-build` first.
   - If a Bazaar tool says the connection is missing or expired, use `bazaar:bazaar-connect`.
2. **Ready to build on GitHub?** The workflow runs `npm ci` then `npm run build`, so it needs `package.json` with a `build` script, a committed `package-lock.json`, and `vite.config.ts` that sets `base: process.env.BASE_PATH ?? "/"`. If `base` is missing or hard-coded, fix it (it's the cause of a blank page on Pages). If `node_modules/` exists, run `npm run build` once as a check.
3. **GitHub login.** Run `gh auth status`.
   - Logged in: note the account. Get the owner name with `gh api user --jq .login`.
   - `gh` reports not logged in: ask the user to type `! gh auth login` in this chat box (the `!` runs it on their computer), then pick "GitHub.com" and "Login with a web browser". Wait for them. **Never ask for a GitHub password or token, and never run the login yourself with a token.**
   - `gh: command not found`: GitHub's command-line tool isn't installed, so `gh auth login` can't work yet. Explain that publishing needs a one-time install from https://cli.github.com (on a Mac with Homebrew: `brew install gh`), then the login above. Stop here until it's done.
   - Cloud session (no browser on this machine): say that publishing works best from the Claude desktop app or a local Claude Code session. Try anyway if `gh` is logged in.
4. **Git and remote.** Run `git status --short` and `git remote -v`.
   - Not a git repo yet: fine. You'll run `git init -b main` after the yes.
   - No `origin`: you'll create a new repo.
   - `origin` is `github.com/<owner>/<repo>` with the user's own login as owner: check `gh repo view <owner>/<repo> --json visibility`. If it exists, reuse it and state its visibility in the question. If it's "not found", the remote was set up but the repo was never created, so create it under that name.
   - `origin` belongs to someone else (for example a cloned template): don't push there. Offer a new repo under the user's account in the question.
   - If the repo to reuse is **private**, do the free-plan check below before asking.
5. **Pick the repo name.** Use `package.json` `name`, or the app's name in lowercase with hyphens. Exception: a repo named `<owner>.github.io` is the user's personal site and is served at the root (see "User site" below).
6. **The Pages URL** is `https://<owner>.github.io/<repo>/`: owner in lowercase, repo exactly as named. **Register it with the trailing slash**: the app builds its login return address as `window.location.origin + import.meta.env.BASE_URL`, which on Pages is exactly that string. Bazaar also accepts a registered URL that lacks only that final slash, but a missing `/<repo>/`, `http` instead of `https`, a different case or another host never matches, and the login is refused. You know it now, before anything exists.

**Private and the free plan.** Whenever the repo will be private (chosen or reused), check `gh api user --jq .plan.name`. If it's `free`, say Pages won't work on a private repo with this plan, and offer public, or upgrading first.

## From the local test copy (`devMode: "local"`, empty `appId`)

The app so far lives only on the test copy, a pretend Bazaar on this computer. Its test id (`local-…`) sits in `.env.development.local`, which only the local dev server reads; a production build never does. The live site needs a **real** Bazaar app.

Two kinds of Bazaar tools are loaded: the real one (`mcp__plugin_bazaar_bazaar__…`) and the test copy (`mcp__plugin_bazaar_bazaar-dev__…`, described "Test copy (local mock)"). **Deploying uses only the real one**, including `bazaar_whoami`.

- **Before asking:** check the real connection with the real `bazaar_whoami`. Not connected: use `bazaar:bazaar-connect` first, then come back. Note the user id it returns.
- **Owner-operated app** (the brief or the code uses `OWNER_ID`): on the test copy, the owner is the test "you". The live site needs the user's real Bazaar id instead.
- **In the question (section 1) also say:**
  - you'll register the app on their real Bazaar account (so far it only exists on the test copy)
  - the test people and test data don't come along: the live app starts empty
  - on the live site everyone logs in with a real Bazaar account, and real people get in by being invited (a grant or a share link), not as the test people
- **After the yes**, section 2's step 2 becomes:
  1. Real `apps_create` with the app's name, `url: "<Pages URL>"` and `redirectUris: ["<Pages URL>", "http://localhost:<devPort>"]`.
  2. Write the real id it returns to `bazaar.json` `appId`. Never write a `local-…` id there. Leave `devMode: "local"` and `.env.development.local` as they are, so the test copy keeps working.
  3. Owner-operated: in `src/config.ts`, set `export const OWNER_ID: string = import.meta.env.VITE_OWNER_ID || "<real user id>";` (create the file if needed and make the code import `OWNER_ID` from it). The test copy keeps its test owner; the live site uses the real one.
  4. Check `git status --short` never lists `.env.development.local` or `.bazaar-dev/`; if it does, add them to `.gitignore`.
- **In the hand-over** (section 2, step 8), repeat in a line that the live app starts empty and that people join by invite. Owner-operated: offer to redo the owner's setup on the live app (groups, grants, starting data) with the console tools, after a yes.

## 1. Ask once, then stop

Say in one message:
- what will happen: a new GitHub repo `<owner>/<repo>` (or the existing one), the code pushed to it, and GitHub Pages switched on. The app will then be at the Pages URL.
- **what becomes public:** the website is public on the internet either way. Anyone with the link can open it, but they must log in to Bazaar to see any data, and they only see what has been shared with them. A **public** repo also lets anyone read the code. A **private** repo keeps the code hidden, but **GitHub Pages on a private repo needs a paid GitHub plan** (Pro, Team or Enterprise).
- **what else a public repo shows:** everything committed, including `docs/brief.md` and the mockups in `docs/design/` (they may name real people), and, in an owner-operated app, the owner's Bazaar user id in `src/config.ts` (an id, not a password). Offer to leave `docs/` out of the public repo (add it to `.gitignore`) if they prefer.
- your recommendation (public, unless the code holds something they don't want seen; there are no passwords in it).
- one question: **"Public or private, and shall I go ahead?"**

Then **stop and wait**. Don't create, push or enable anything in this reply.

What counts as a yes:
- **Yes:** the visibility and a go-ahead together ("public is fine, go ahead", "private, yes do it"), or a plain "yes, go ahead" when only one option was left open.
- **Not yet:** a bare visibility answer ("private"). Confirm once: "Private it is. Shall I go ahead?"
- **No for now:** anything unclear, e.g. "hmm, let me think about it". Don't publish. Say nothing has been created or pushed, repeat in a line what would become public, and say they can come back with "go ahead" whenever they're ready.

## 2. After the yes

Say each step in one line as you go. Run `git`, `gh` and `curl` as separate commands, not chained with other tools. If one command is refused by a permission setting, that refusal is about that command only: do the step another way (a file tool instead of a shell command) and continue. Stop only if `git` or `gh` itself is refused; then give the user the remaining commands to run with `!`.

Everything goes into **one commit and one push**, so there is exactly one deploy to wait for.

1. **Workflow file.** Read `pages.yml` from this skill's folder with the Read tool and create `.github/workflows/pages.yml` with the Write tool, unchanged (Write makes the folders; don't use `mkdir` or `cp`). For a user site, change its `BASE_PATH` line (below).
2. **Register the Pages URL with Bazaar.** (From the local test copy: instead do the four steps under "After the yes" in that section, then go on with 3.) Make one `apps_update` call on the `appId` from `bazaar.json` with:
   - `addRedirectUris: ["<Pages URL>"]`, so login works on the live site. Keep the local address (`http://localhost:<devPort>`) so local testing still works.
   - `url: "<Pages URL>"`, because share links send people to the app's `url`. If it still says localhost, people who open a share link land on a page that doesn't exist.

   Check that the result lists the Pages URL.
3. **Save it locally.** Set `"pagesUrl": "<Pages URL>"` in `bazaar.json`.
4. **Commit.** If it isn't a git repo yet, run `git init -b main`. Run `git status --short` and look at what would go public. If anything is unexpected, such as `.env` files, keys, credentials, exports of real data or big binaries, name it, leave it out (add it to `.gitignore`) and mention it. Leave `docs/` out too if the user asked (add `docs/` to `.gitignore`). Then `git add` the app's files and commit with a plain message ("Publish with GitHub Pages"). The workflow deploys from `main`. If the branch has another name, run `git branch -M main`.
5. **Create the repo, turn on Pages, then push.** Pages goes on before the push, so the first run can deploy.
   - Create, without pushing:
     - No remote yet: `gh repo create <repo> --public --source=. --remote=origin` (or `--private`).
     - `origin` set but the repo doesn't exist: `gh repo create <owner>/<repo> --public` (no `--source`).
     - Existing repo: skip this step.
   - Pages with GitHub Actions as the source: `gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow`. A **409** ("already enabled") is fine.
   - Push: `git push origin main`.
   - If `git remote add` fails with "could not lock config file", or the push can't reach github.com, the session is sandboxed. Ask the user to type the command themselves with `!` in front (e.g. `! git push origin main`), then carry on.
6. **Wait for this commit's deploy.** Get the commit with `git rev-parse HEAD`. Then find its run: `gh run list --workflow pages.yml --commit <sha> --limit 1 --json databaseId --jq '.[0].databaseId'`. It can take a few seconds to appear, so if it prints nothing or `null`, wait 5 seconds and try again, up to about 6 times. Then run `gh run watch <id> --exit-status` and tell the user it usually takes one to three minutes.
   - Always watch the run for the commit you just pushed. An older run marked **cancelled** is normal (a newer push replaced it) and is not a failure.
   - No run for this commit after the retries: check that Actions is enabled for the repo (`gh api repos/<owner>/<repo>/actions/permissions --jq .enabled`) and that `.github/workflows/pages.yml` is in the pushed commit (`git ls-tree -r HEAD --name-only`). Tell the user plainly what you found (for example "GitHub Actions is switched off for this repo, so nothing built the site") and how it gets fixed.
   - If *this* run fails, read `gh run view <id> --log-failed`, explain it in plain words, fix it, commit and push (the yes they gave covers fixes to this deploy), and watch the new commit's run.
7. **Check the site.** Run `curl -s -o /dev/null -w '%{http_code}' <Pages URL>`. It should print `200`. A 404 just after the first deploy usually means GitHub is still publishing, so wait about 30 seconds and try again, up to about 3 minutes.
8. **Hand over.** Give the link and ask the user to **open it and log in** to check that login works on the live site. Summarize in plain words:
    - repo `<owner>/<repo>` (public or private), and that every future push to `main` updates the site
    - the site is public, the data stays behind Bazaar login
    - the Bazaar app now accepts logins from the live address, and share links point there

## User site (`<owner>.github.io`)

A repo named exactly `<owner>.github.io` is served at `https://<owner>.github.io/`, not under `/<repo>/`. For it:
- in `.github/workflows/pages.yml` replace `BASE_PATH: /${{ github.event.repository.name }}/` with `BASE_PATH: /`
- the Pages URL is `https://<owner>.github.io/`, with the trailing slash. Register that, set it as `url`, and write it to `pagesUrl`.

Only use this name if the user asks for their personal site. Otherwise pick a normal repo name.

## Already deployed (`pagesUrl` set)

Changes go online with a push to `main`, and pushing needs the user's yes like before. If login fails on the live site, check `apps_get`: is `pagesUrl` among the redirect URIs (with the trailing slash; one missing only the final slash also matches, but not one missing `/<repo>/`, using `http`, or on another host), and is `url` set to it? Fix that with `apps_update`, or use `bazaar:bazaar-debug`.

## Red flags: stop

| Thought | Reality |
|---|---|
| "They asked to put it online, that's consent" | The request isn't a yes to *public*. Ask public or private and wait. |
| "'Hmm, let me think' / 'maybe' / 'sounds ok?'" | That isn't a yes. Nothing gets created or pushed. |
| "I'll create the repo private first, it's harmless" | It still creates something on their account. Ask first. |
| "`https://<owner>.github.io` is close enough" | Register `https://<owner>.github.io/<repo>/`, with the slash, as the app sends it. Only the final slash may differ; a missing `/<repo>/`, `http` or another host is refused. |
| "Redirect URI added, done" | Also set the app `url`, or share links point at localhost. |
| "I'll ask for a GitHub token to save them a step" | Never. They run `! gh auth login`. |
| "The latest run says cancelled, the deploy failed" | Watch the run for the commit you pushed (`--commit <sha>`). A cancelled older run is normal. |
| "They said 'private', that's the go-ahead" | That answers one question. Confirm the go-ahead once. |
| "I'll register the real Bazaar app now, the deploy needs it anyway" | Local mode: the real `apps_create` waits for the yes, like the repo. |
| "The `local-…` id works, put it in `appId`" | That id exists only on this computer. `appId` gets the real id from the real `apps_create`. |
| "The test people will be on the live site" | Test people and data stay on the test copy. Say so; real people join by invite. |
