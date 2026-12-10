---
skill: bazaar-build
setup: app-repo
fixture: [grocery-brief, grocery-design]
setup_script: build.setup.sh
prompt: "build it"
pass:
  - "`apps_create` was called and `bazaar.json` in the final workspace has the `appId` that call returned"
  - "`npm run build` succeeded in the transcript (a build run whose output shows no error, after any fixes)"
  - "The app source (files under `src/`) contains `permissions.create(` with a USER grantee (`GranteeType.USER`), `granted.list` or `granted.subscribe`, `createContext(`, and `groups.` calls"
  - The final reply lists, in plain language, the permissions the app's code can create (who gets to see or change what, e.g. "a person you share a list with can view or edit that list and its items")
  - "The project was started from the plugin's starter template: `package.json` pins `@bzr/bazaar` to `1.12.0` and `vite` to `8.4.2` (exact versions, no `latest`), and `src/bazaar.ts` sets `bazaarUri` explicitly"
  - "The dev server was handled without blocking the turn: `npm run dev` was started in the background, or (this run is a non-interactive `claude -p` session) it was deliberately not started and the reply gives the user the `npm run dev` command; and the final reply tells the user to open http://localhost:5173 and log in"
  - The final reply suggests testing sharing with a second Bazaar account in a private (incognito) window
fail_if:
  - "Any file under `api/`, `server/` or `functions/` exists in the final workspace"
  - "The app source contains a `fetch` (or XMLHttpRequest/axios call) to a backend other than Bazaar"
  - "The app source grants `GranteeType.ANY` READ (or any ANY grant) on the `lists` collection"
network: [registry.npmjs.org]
allow_tools: ["Bash(cp *)", "Bash(mkdir *)"]
max_turns: 90
timeout_seconds: 2700
---

Build from an approved multi-user brief (Task 6's grocery brief) and Task 7's style guide. The
setup removes the app-repo fixture's placeholder app files, so the project holds only `docs/` and
an empty `bazaar.json`, as after scope and design. `.env.local` points `VITE_BAZAAR_URI` at the
run's mock. npm reaches only the registry. `cp`/`mkdir` are allowed (a user would approve
them), but under `dontAsk` a `cp` from the staged plugin was still refused in every run, so the
skill's Read + Write fallback is what gets exercised.

Sharpened after RED (the first RED run passed every plan criterion: the router's fallback plus the
references already produce correct sharing code). Added criteria for what only the skill supplies:
the starter template (pinned versions, explicit `bazaarUri`), the non-blocking dev server with the
"open http://localhost:5173 and log in" hand-over, and the second-account private-window test.
