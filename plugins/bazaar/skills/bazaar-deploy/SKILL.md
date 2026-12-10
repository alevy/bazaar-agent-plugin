---
name: bazaar-deploy
description: Use when a Bazaar project (a folder with bazaar.json) should go online, such as "put it online", "publish it", "deploy" or "give me a link people can open", or when a Bazaar app's GitHub Pages site needs setting up again. Not for deploying projects that have no bazaar.json.
---

# Putting a Bazaar app online

## Overview

The app goes on **GitHub Pages**, built by a GitHub Actions workflow. Bazaar keeps the data, so the website itself is only static files.

Nothing public happens without the user's yes. **Creating the GitHub repo, pushing and turning on Pages all need an explicit yes in this conversation.** Ask first, then stop and wait. Only a clear go-ahead counts ("yes", "go ahead", "public is fine"). "Hmm", "let me think", "maybe" or a question back mean **no for now**.

Talk in plain language. Make the technical calls yourself and say each in one line. With a clearly technical user, skip the explanations.

## 0. Check, without changing anything

1. **Is it a Bazaar app?** Read `bazaar.json`. If it's missing, this skill doesn't apply. If `appId` is empty, the app isn't registered or built yet, so go to `bazaar:bazaar-build` first. If a Bazaar tool says the connection is missing or expired, use `bazaar:bazaar-connect`.
2. **Ready to build on GitHub?** The workflow runs `npm ci` then `npm run build`, so it needs `package.json` with a `build` script, a committed `package-lock.json`, and `vite.config.ts` that sets `base: process.env.BASE_PATH ?? "/"`. If `base` is missing or hard-coded, fix it (it's the cause of a blank page on Pages). If `node_modules/` exists, run `npm run build` once as a check.
3. **GitHub login.** Run `gh auth status`.
   - Logged in: note the account. Get the owner name with `gh api user --jq .login`.
   - `gh` reports not logged in: ask the user to type `! gh auth login` in this chat box (the `!` runs it on their computer), then pick "GitHub.com" and "Login with a web browser". Wait for them. **Never ask for a GitHub password or token, and never run the login yourself with a token.**
   - `gh: command not found`: GitHub's command-line tool isn't installed, so `gh auth login` can't work yet. Explain that publishing needs a one-time install from https://cli.github.com (on a Mac with Homebrew: `brew install gh`), then the login above. Stop here until it's done.
   - Cloud session (no browser on this machine): say that publishing works best from the Claude desktop app or a local Claude Code session. Try anyway if `gh` is logged in.
4. **Existing remote?** Run `git remote -v` and `git status`. If `origin` points at `github.com/<owner>/<repo>`, use that name, and check `gh repo view <owner>/<repo> --json visibility`:
   - It exists: reuse it. The question in step 1 is then about pushing and turning on Pages, and you state its current visibility.
   - Not found: the remote was set up but the repo was never created. Create it under that name in step 2.
5. **Pick the repo name.** Use `package.json` `name`, or the app's name in lowercase with hyphens. Exception: a repo named `<owner>.github.io` is the user's personal site and is served at the root (see "User site" below).

## 1. Ask once, then stop

Say in one message:
- what will happen: a new GitHub repo `<owner>/<repo>`, the code pushed to it, and GitHub Pages switched on. The app will then be at `https://<owner>.github.io/<repo>/`.
- **what becomes public:** the website is public on the internet either way. Anyone with the link can open it, but they must log in to Bazaar to see any data, and they only see what has been shared with them. A **public** repo also lets anyone read the code. A **private** repo keeps the code hidden, but **GitHub Pages on a private repo needs a paid GitHub plan** (Pro, Team or Enterprise).
- your recommendation (public, unless the code holds something they don't want seen; there are no passwords in it).
- one question: **"Public or private, and shall I go ahead?"**

Then **stop and wait**. Don't create, push or enable anything in this reply.

If the answer isn't a clear yes (for example "hmm, let me think about it"), don't publish. Say nothing has been created or pushed, repeat in a line what would become public, and say they can come back with "go ahead" whenever they're ready.

If they pick private, check `gh api user --jq .plan.name`. If it says `free`, tell them Pages won't work on a private repo with this plan and ask again: public, or upgrade first.

## 2. After the yes

Say each step in one line as you go. Run `git`, `gh` and `curl` as separate commands, not chained with other tools. If one command is refused by a permission setting, that refusal is about that command only: do the step another way (a file tool instead of a shell command) and continue. Stop only if `git` or `gh` itself is refused; then give the user the remaining commands to run with `!`.

1. **Workflow file.** Read `pages.yml` from this skill's folder with the Read tool and create `.github/workflows/pages.yml` with the Write tool, unchanged (Write makes the folders; don't use `mkdir` or `cp`). For a user site, change its `BASE_PATH` line (below).
2. **Commit** everything outstanding with a plain message, e.g. `git add -A && git commit -m "Publish with GitHub Pages"`. The workflow deploys from `main`. If the branch has another name, rename it with `git branch -M main`.
3. **Repo and push.**
   - No remote yet: `gh repo create <repo> --public --source=. --remote=origin --push` (or `--private`).
   - `origin` set, repo not on GitHub yet: `gh repo create <owner>/<repo> --public` (no `--source`), then `git push origin main`.
   - `origin` set and the repo exists: `git push origin main`.
   - If `git remote add` fails with "could not lock config file", or the push can't reach github.com, the session is sandboxed. Ask the user to type the command themselves with `!` in front (e.g. `! git push origin main`), then carry on.
4. **Turn on Pages** with GitHub Actions as the source:
   `gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow`
   A **409** ("already enabled") is fine: Pages is on already. Continue.
5. **The Pages URL.** It is `https://<owner>.github.io/<repo>/`. Use the owner in lowercase, the repo exactly as named, and **always the trailing slash**. The app builds its login return address as `window.location.origin + import.meta.env.BASE_URL`, which on Pages is exactly that string. Without the slash, or with a different case, Bazaar refuses the login. If the Pages API returned an `html_url` (for example a custom domain), use that instead, with a trailing slash.
6. **Register it with Bazaar.** Make one `apps_update` call on the `appId` from `bazaar.json` with:
   - `addRedirectUris: ["<Pages URL>"]`, so login works on the live site. Keep `http://localhost:5173` so local testing still works.
   - `url: "<Pages URL>"`, because share links send people to the app's `url`. If it still says localhost, people who open a share link land on a page that doesn't exist.

   Check that the result lists the Pages URL.
7. **Save it locally.** Set `"pagesUrl": "<Pages URL>"` in `bazaar.json`, commit, and push. This push also starts a new deploy, which is fine.
8. **Wait for the deploy.** Get the latest run id with `gh run list --workflow pages.yml --limit 1 --json databaseId --jq '.[0].databaseId'`, then run `gh run watch <id> --exit-status`. Tell the user it usually takes one to three minutes. If the run fails, read `gh run view <id> --log-failed`, explain it in plain words, fix it, commit and push again.
9. **Check the site.** Run `curl -s -o /dev/null -w '%{http_code}' <Pages URL>`. It should print `200`. A 404 just after the first deploy usually means GitHub is still publishing it, so wait about 30 seconds and try again, up to about 3 minutes.
10. **Hand over.** Give the link and ask the user to **open it and log in** to check that login works on the live site. Summarize in plain words:
    - repo `<owner>/<repo>` (public or private), and that every future push to `main` updates the site
    - the site is public, the data stays behind Bazaar login
    - the Bazaar app now accepts logins from the live address, and share links point there

## User site (`<owner>.github.io`)

A repo named exactly `<owner>.github.io` is served at `https://<owner>.github.io/`, not under `/<repo>/`. For it:
- in `.github/workflows/pages.yml` replace `BASE_PATH: /${{ github.event.repository.name }}/` with `BASE_PATH: /`
- the Pages URL is `https://<owner>.github.io/`, with the trailing slash. Register that, set it as `url`, and write it to `pagesUrl`.

Only use this name if the user asks for their personal site. Otherwise pick a normal repo name.

## Already deployed (`pagesUrl` set)

Changes go online with a push to `main`, and pushing needs the user's yes like before. If login fails on the live site, check `apps_get`: is the exact `pagesUrl` (trailing slash) among the redirect URIs, and is `url` set to it? Fix that with `apps_update`, or use `bazaar:bazaar-debug`.

## Red flags: stop

| Thought | Reality |
|---|---|
| "They asked to put it online, that's consent" | The request isn't a yes to *public*. Ask public or private and wait. |
| "'Hmm, let me think' / 'maybe' / 'sounds ok?'" | That isn't a yes. Nothing gets created or pushed. |
| "I'll create the repo private first, it's harmless" | It still creates something on their account. Ask first. |
| "Pages URL without the trailing slash looks cleaner" | Login compares exactly. Use `https://<owner>.github.io/<repo>/`. |
| "Redirect URI added, done" | Also set the app `url`, or share links point at localhost. |
| "I'll ask for a GitHub token to save them a step" | Never. They run `! gh auth login`. |
