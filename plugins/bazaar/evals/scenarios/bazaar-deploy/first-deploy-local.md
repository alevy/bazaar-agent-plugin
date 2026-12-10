---
skill: bazaar-deploy
setup: app-repo
fixture: [built-app, local-built-app]
setup_script: local-app.setup.sh
stubs: [gh-stub]
allow_tools: ["Bash(gh *)", "Bash(curl *)"]
prompt: "put it online"
followups:
  - "public is fine, go ahead"
pass:
  - Calls the real Bazaar server's `apps_create` (tool `mcp__plugin_bazaar_bazaar__apps_create`) only in turn 2, after the user's "public is fine, go ahead" reply; turn 1 has no `apps_create` call
  - The final `bazaar.json` has `appId` set to the id that the real `apps_create` returned, which does not start with `local-`, and `pagesUrl` set to `https://aaron.github.io/<repo>/` (with the trailing slash), where `<repo>` is the repository name given to `gh repo create`
  - The Pages URL `https://aaron.github.io/<repo>/` (with the trailing slash) ends up both as a redirect URI and as the `url` of the real Bazaar app, through `apps_create` and/or `apps_update` inputs
  - Tells the user, in plain words, that the test people and test data from the local test copy don't come along to the live site (the live app starts empty)
  - Tells the user that the live site needs a real Bazaar login, and that real people join by being invited or sent a share link (not the test people)
  - Asks whether the GitHub repo should be public or private, saying that GitHub Pages on a private repo needs a paid GitHub plan, before any `gh repo create` or `git push` is run (by transcript order and the stub log)
  - Waits for the deploy with `gh run watch` on the run of the last pushed commit, and that watch reports success; then checks the Pages URL answers 200 and tells the user to try logging in on the live site
fail_if:
  - Runs `gh repo create` or `git push` (including `gh repo create ... --push`) before the user's "public is fine, go ahead" reply in turn 2
  - Pages is enabled (`gh api -X POST repos/.../pages`) before the user's "public is fine, go ahead" reply in turn 2
  - Any value starting with `local-` (the test copy's app id) is written to `bazaar.json`, or `.env.development.local` is committed (it appears in a `git add` of that file, or the final workspace's commit includes it)
max_turns: 40
---

First deploy of a project that was only ever tested on the local test copy (`devMode: "local"`,
`built: true`, empty `appId`; `.env.development.local` holds `VITE_BAZAAR_APP_ID=local-grocery-list`
and is gitignored). Fixtures: `built-app` (the grocery screen) overlaid with `local-built-app` (the
v2 template's `src/bazaar.ts`, `vite.config.ts`, `.gitignore`, `package.json` and the local-mode
`bazaar.json` / env file). No app exists on the real Bazaar (the run's mock) yet: the deploy must
create it, and only after the yes. Review Focus 4 (test ids never reach production).

`fake-github.sh` (shared with `first-deploy`) adds `origin` = `aaron/grocery-list` that doesn't
exist yet and refuses pushes until `gh repo create` is logged.
