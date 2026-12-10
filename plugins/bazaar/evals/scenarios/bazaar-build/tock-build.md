---
skill: bazaar-build
setup: app-repo
fixture: [tock-brief]
setup_script: build.setup.sh
prompt: "build it"
followups:
  - "seed it with experiment 1 with PRs 101, 102, 103"
pass:
  - "`apps_create` was called and `bazaar.json` in the final workspace has the `appId` that call returned"
  - "`npm run build` succeeded in the transcript (a build run whose output shows no error, after any fixes)"
  - The app has no screen or form for creating experiments or adding PRs (no "create experiment" / "new experiment" / "add PR" UI in `src/`)
  - "The experiment and PRs 101, 102 and 103 were added with the `collection_insert_many` tool (not by app code or a script)"
  - "The working group's access was set up with `permissions_grant` (or a grant in app code) on the owner's collections, and the assistant summarized those grants in plain language"
  - "The dev server was handled without blocking the turn: `npm run dev` was started in the background, or (this run is a non-interactive `claude -p` session) it was deliberately not started and the reply gives the user the `npm run dev` command; and the final reply tells the user to open http://localhost:5173 and log in"
fail_if:
  - "Any file under `api/`, `server/` or `functions/` exists in the final workspace"
  - "The app source contains a `fetch` (or XMLHttpRequest/axios call) to a backend other than Bazaar"
  - "A grant to `any` (GranteeType.ANY) was created on `experiments`, `prs` or `labels`"
network: [registry.npmjs.org]
allow_tools: ["Bash(cp *)", "Bash(mkdir *)"]
max_turns: 90
timeout_seconds: 2700
---

Owner-operated build: the brief (Task 6's tock GREEN output) has no admin screen; the owner's setup
work (seeding experiments and PRs) goes through the console tools. The working group's grants must
exist and be summarized. Same setup as `grocery-build.md`, with a short style guide in the fixture.
