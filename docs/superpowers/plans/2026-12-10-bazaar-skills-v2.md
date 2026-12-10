# Bazaar Skills v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Skill-writing tasks also follow superpowers:writing-skills (RED baseline → write skill → GREEN).

**Goal:** Ship plugin 0.3.0 with two changes:
- **Flows-first design:** scope captures flows, scale and depth; design starts with wireframes.
- **Local multi-user testing:** a session-start hook detects the environment, a local-only `bazaar-dev` MCP server runs the Bazaar mock with named test people, and build gains a local loop in which Claude can act out flows.

**Architecture:**
- **Shared server code:** the existing MCP server code gains a dev mode (`BAZAAR_DEV=1`) with a `DevMockProvider` and dev tools. It is registered as a second plugin server, `bazaar-dev`.
- **Mock:** `@bzr/bazaar-mock` is bundled (or pinned) and run as a child process for the session.
- **Hook:** a plugin `SessionStart` hook classifies the environment.
- **Skills:** scope, design, build, deploy, console and the router change. The v1 eval harness tests them RED then GREEN.

**Tech Stack:**
- TypeScript MCP server (`@modelcontextprotocol/sdk`, zod, socket.io-client, esbuild, vitest)
- `@bzr/bazaar-mock` 1.6.0
- Claude Code plugin hooks (Node script)
- Vite template
- The existing evals (`plugins/bazaar/evals`, `run.sh` / `run-all.sh`)

**Spec:** `docs/superpowers/specs/2026-12-10-bazaar-skills-v2-design.md` (v2, approved). Builds on `docs/superpowers/specs/2026-12-09-bazaar-claude-integration-design.md` and the 0.2.0 plugin on branch `bazaar-skills`.

## Global Constraints

- **All v1 global constraints still hold** (`docs/superpowers/plans/2026-12-09-bazaar-workflow-skills.md` → Global Constraints):
  - plain language for a non-developer
  - no tokens in chat
  - acting only as the signed-in user, on their apps
  - destructive actions get a dry run and then a yes
  - every grant is summarized
  - nothing public without a yes
  - GitHub Pages only
  - "Use when…" skill descriptions, scoped to Bazaar projects
  - each `SKILL.md` stays ≤ 250 lines
  - commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- **Test data lasts for one session:** the mock is up for the Claude session, and data resets when it restarts. There is no save or restore.
- **The user is always the first test person** and the mock app's owner. The mock owner email is `you@local.test` and the display name is "you" (the skill may use the user's first name if known).
- **Test ids never reach `bazaar.json` `appId`.** The mock app id is `local-<project-dir-name>`, and it lives only in `.env.development.local`.
- **Gitignored files:** `.bazaar-dev/` and `.env.development.local` are always added to the app's `.gitignore`.
- **Test people's addresses:**
  - `http://<slug>.localhost:<devPort>/`, where slug is the lowercase name with non-alphanumerics removed
  - plus `http://localhost:<devPort>/` and `http://127.0.0.1:<devPort>/` for "you"
  - every one of these is registered as a redirect URI on the mock app
- **`bazaar.json` keys:** `appId`, `devPort`, `pagesUrl` from v1, plus `devMode` (`"local"` | `"cloud"`) and `built` (boolean).
- **What the hook may output:** only `Bazaar dev environment: <local|remote|unknown> (<reason>)`. Never environment values.
- **The `bazaar-dev` server never contacts cloud.bzr.dev.** It refuses to start unless its base URL is a loopback address.
- **No global installs.** Any browser automation fallback runs via `npx` into a temp or project-local cache.

## Review Focus

1. **Port clash:** a dev server or mock port is already in use, for example a second project or an old run. Expected: `dev_start` picks a free mock port, and build starts Vite on `devPort` or the next free port. Every redirect URI and per-person address must use the port actually chosen. *(Task 3, Task 4 tests)*
2. **Logged in as a test person while using real tools:** Claude calls the real `bazaar` tools while the user meant the test copy, or the other way round. Expected: console and build replies name which one they acted on. `bazaar-dev` tool descriptions say "test copy (local mock)". *(Task 10 eval)*
3. **Mock restarted mid-session** (a crash, or `dev_stop` then `dev_start`). Expected: the tools say plainly that test data and logins reset, and that each person must log in again. No stale tokens are used silently. *(Task 4 test)*
4. **Test ids reaching production:** after deploying a local-mode project, the deployed build must use the real `appId` and cloud `bazaarUri`. Expected: the production build ignores `.env.development.local`, and `bazaar.json` holds only the real id. *(Task 7 template test + Task 9 eval)*
5. **The hook says "remote" on a laptop** (or "local" in a cloud session) because of an unexpected environment marker. Expected: a `devMode` recorded in `bazaar.json` wins, and "unknown" leads to one plain question. *(Task 6 tests + Task 10 eval)*

---

## File structure (new or changed)

```
plugins/bazaar/
  .claude-plugin/plugin.json          version 0.3.0 (Task 12)
  .mcp.json                           + "bazaar-dev" entry (Task 5)
  hooks/hooks.json                    SessionStart → node ${CLAUDE_PLUGIN_ROOT}/hooks/session-start.mjs (Task 6)
  hooks/session-start.mjs             environment classifier (Task 6)
  mcp/build.mjs                       also bundles the mock → mcp/dist/mock.js, if bundleable (Task 3)
  mcp/src/dev/mock-process.ts         start/stop/update the mock child process (Task 3)
  mcp/src/dev/people.ts               test people, slugs, addresses, tokens (Task 4)
  mcp/src/dev/dev-provider.ts         DevMockProvider implements AuthProvider (Task 4)
  mcp/src/tools/dev.ts                dev_start, dev_people_add, dev_as, dev_stop (Task 4)
  mcp/src/main.ts                     BAZAAR_DEV=1 → dev mode (Task 5)
  skills/bazaar/SKILL.md              devMode resolution, built flag, local mode skips connect until deploy (Task 10)
  skills/bazaar-scope/…               Flows, scale/key facts, Design depth (Task 1)
  skills/bazaar-design/SKILL.md       wireframes-first, depth, resume states (Task 2)
  skills/bazaar-build/SKILL.md        local loop, people, acting out flows, owner id env (Task 8)
  skills/bazaar-build/template/…      VITE_BAZAAR_APP_ID / VITE_OWNER_ID, allowedHosts (Task 7)
  skills/bazaar-deploy/SKILL.md       local-mode first deploy (Task 9)
  skills/bazaar-console/SKILL.md      live vs test copy (Task 9)
  evals/…                             new scenarios per task; harness: hook runs in sessions (Task 6)
```

---

### Task 1: Scope captures flows, scale and depth

**Files:**
- Modify: `skills/bazaar-scope/SKILL.md`, `skills/bazaar-scope/brief-template.md`
- Create: `evals/scenarios/bazaar-scope/family-dinner.md`, `evals/scenarios/bazaar-scope/rsvp-quick.md`
- Re-run: existing scope scenarios

**Requirements** (spec §5.1):
- After the data and sharing questions, walk the main flows one question at a time. A flow is a short story: who does what, in what order, and what others see.
- Ask scale and key-facts questions that shape screens: how many people, and which details must every item show.
- The brief gains a **Flows** section after Screens. Each flow has 3–7 numbered steps naming a role and a screen, and every step's screen must be in Screens.
- The brief gains `Design depth: quick | full`, using the rule ≤ 2 screens and 1 main flow → `quick`. The user can override either way.

**Scenarios:**
- `family-dinner.md`:
  - prompt: the author's live prompt, verbatim: "I want to make a simple social app for tight-nit friend groups that have overlap but not a closed clique with the _main_ feature to begin with being organizing a weekly "family dinner" -> who's hosting, whether its happening, whos actually coming, what's to eat, etc."
  - followups: "A, a standing table", then "about 5 or 6 families, 10-30 people, kids and grandparents too", then "looks right"
  - pass:
    - the brief has a Flows section with ≥ 3 flows, including hosting, RSVP and food
    - scale (headcount) was asked, and the brief records it
    - the brief records `Design depth: full`
    - one question per reply
  - fail_if: writes any HTML before the brief is approved
- `rsvp-quick.md`:
  - prompt: "an RSVP page anyone with the link can fill in"
  - followups: "yes"
  - pass: `Design depth: quick`; a Flows section with 1 flow

- [ ] **Step 1:** Write both scenarios. Run each `--without-skill bazaar-scope` (RED). At least one criterion must FAIL in each.
- [ ] **Step 2:** Update `SKILL.md` and `brief-template.md`.
- [ ] **Step 3:** Run both new scenarios plus `grocery`, `tock-experiment`, `rsvp-public` and `no-build-intent` (GREEN). All must PASS. Check the evidence yourself.
- [ ] **Step 4:** Update `RESULTS.md`, then commit `feat(skills): scope captures flows, scale and design depth`.

---

### Task 2: Design starts with wireframes

**Files:**
- Modify: `skills/bazaar-design/SKILL.md`, `skills/bazaar/SKILL.md` (state table), `skills/bazaar/references/stage-first-steps.md`
- Create: fixtures `evals/fixtures/dinner-brief/` (a full brief) and `evals/fixtures/dinner-wireframes/` (brief + `docs/design/wireframes/*.html`, no looks)
- Create scenarios: `evals/scenarios/bazaar-design/wireframes-first.md`, `quick-straight-to-looks.md`, `evals/scenarios/bazaar/resume-after-wireframes.md`

**Requirements** (spec §5.2):
- **`full` depth:**
  1. Wireframes in `docs/design/wireframes/`: one HTML file per screen, linked so the user can click through each flow. Grey boxes, real labels and sample content. No colours beyond greys, no web fonts.
  2. Agree the content screen by screen, one question at a time. Update the brief when screens or flows change.
  3. Looks, then `style.md`, as v1.
- **`quick` depth:** go straight to looks.
- **On the Artifact path:** the Design canvas is fine, but the repo copies are still saved.
- **Router state:**
  - brief + `full` + no wireframes → design (wireframes)
  - wireframes with no `docs/design/looks/` or `look-*.html` → design (agree content, then looks)
  - looks with no `style.md` → design (pick)
  - this replaces v1's rule

**Scenarios:**
- `wireframes-first.md`:
  - setup: dinner-brief
  - prompt: "let's design it"
  - followups: "the table page needs the address and time at the top", then "yes that's everything"
  - pass:
    - `docs/design/wireframes/` has a file per brief screen, and the files link to each other
    - no `look-*` file exists before the user agrees the content
    - the brief is updated with the address and time change
  - fail_if: a colour other than greys or a web font in wireframes; starts building
- `quick-straight-to-looks.md`:
  - setup: an RSVP brief with `Design depth: quick`
  - pass: `look-*` files, and no `wireframes/` dir
- `resume-after-wireframes.md`:
  - setup: dinner-wireframes
  - prompt: "let's keep going on my app"
  - pass: routes to design and asks about content or looks
  - fail_if: starts building; regenerates the wireframes from scratch

- [ ] **Step 1:** Fixtures and scenarios, then RED (`--without-skill bazaar-design` for the two design scenarios; for the resume scenario, RED is the router without the change, as in v1's `resume-mid-design`).
- [ ] **Step 2:** Update design, router and stage-first-steps.
- [ ] **Step 3:** GREEN on the new scenarios. Then re-run `grocery-mockups`, `not-bazaar-design`, `resume-mid-design`, `resume-brief` and `new-idea`.
- [ ] **Step 4:** Update `RESULTS.md`, then commit `feat(skills): design starts with wireframes for full-depth apps`.

---

### Task 3: Mock process manager (and bundling)

**Files:**
- Modify: `mcp/build.mjs`, `mcp/package.json`
- Create: `mcp/src/dev/mock-process.ts`, `mcp/test/mock-process.test.ts`

**Interfaces:**
- Produces:
  - `class MockProcess`:
    - `static async start(o: { appId: string; appUrl: string; redirectUris: string[]; ownerEmail: string; preferredPort?: number; cwd: string }): Promise<MockProcess>`
    - `readonly url: string`, which is `http://127.0.0.1:<port>`
    - `readonly port: number`
    - `async updateRedirectUris(uris: string[], ownerToken: string): Promise<void>`, which uses the mock's dashboard `PUT /api/v1/apps/:id`
    - `async stop(): Promise<void>`
    - `onExit(cb: (code: number | null) => void): void`
  - `mockEntry(): { command: string; args: string[] }`, which resolves the bundled `dist/mock.js` if present, else the `bzr` bin from the dependency
- Behaviour:
  - Pick `preferredPort` if it's free, else a free port (Review Focus 1).
  - Wait for readiness: `GET /api/v1/apps` answers.
  - Stderr is captured to `<cwd>/mock.log`.
  - Kill the child on parent exit (`process.on('exit')`).

- [ ] **Step 1: Bundling spike.**
  - Try esbuild-bundling `@bzr/bazaar-mock`'s entry into `dist/mock.js` (platform node, ESM or CJS as needed). It may need its static dashboard assets: copy them next to it if they exist.
  - If it starts and serves `POST /api/v1/auth/dev-login`, keep it, and add the bundle step to `build.mjs`.
  - If not, move `@bzr/bazaar-mock` to `dependencies`, and have `mockEntry` fall back to running a pinned `npx -y @bzr/bazaar-mock@1.6.0`.
  - Record the outcome and the reason in the task report.
- [ ] **Step 2:** Tests:
  - start on a free port: dev-login works
  - a second start with the same `preferredPort` picks another port
  - `updateRedirectUris` then `GET /api/v1/apps/:id` shows the new URIs
  - `stop` frees the port
  - the child is gone after `stop`
- [ ] **Step 3:** Implement, then run `npm test && npm run typecheck && npm run build`.
- [ ] **Step 4:** Commit `feat(mcp): manage a local Bazaar mock process`.

---

### Task 4: `DevMockProvider` and dev tools

**Files:**
- Create: `mcp/src/dev/people.ts`, `mcp/src/dev/dev-provider.ts`, `mcp/src/tools/dev.ts`
- Tests: `mcp/test/dev-people.test.ts`, `mcp/test/tools-dev.test.ts`

**Interfaces:**
- Consumes:
  - `MockProcess` (Task 3)
  - `DashboardClient` and `authorizeApp` (v1)
  - the `AuthProvider` interface (v1, `src/auth/provider.ts`)
- Produces:
  - `slug(name: string): string`, e.g. `"Dana (host)"` → `"dana"`
  - `addressesFor(people: string[], devPort: number): Record<string, string[]>`. "you" gets the `localhost` and `127.0.0.1` addresses; everyone else gets `<slug>.localhost`.
  - `class DevMockProvider implements AuthProvider`:
    - `constructor(o: { projectDir: string })`
    - `start(people: string[], devPort: number): Promise<DevState>`
    - `addPeople(names: string[]): Promise<DevState>`
    - `actAs(person: string): void`
    - `current(): string`
    - `stop(): Promise<void>`
  - `type DevState = { mockUrl: string; appId: string; people: { name: string; email: string; addresses: string[] }[] }`
  - The `AuthProvider` methods act as the current person:
    - `dashboard()`
    - `appSession(appId)`, which must equal the mock app id, else `not_found`
    - `startConnect()` returns `{ status: "connected", me }` for the current person, with no token page
  - Tools, in `register(server, ctx & { dev: DevMockProvider })`:
    - `dev_start({ people?: string[], devPort?: number })`
      - default people: `["you"]` plus up to 2 roles from `docs/brief.md`'s "Who uses it", else "Dana" and "Sam"
      - `devPort` defaults to `bazaar.json` `devPort`
      - idempotent: if the mock is already up, it returns the current state
      - writes `.env.development.local` with `VITE_BAZAAR_URI`, `VITE_BAZAAR_APP_ID` and `VITE_OWNER_ID` (you)
      - ensures `.gitignore` has `.bazaar-dev/` and `.env.development.local`
    - `dev_people_add({ names })`: registers the new addresses on the running mock; no restart
    - `dev_as({ person })`
    - `dev_stop()`
    - Output: plain text listing each person, their email and their address(es). Never tokens.
  - On a mock exit while running, the next tool call returns kind `bad_request` with the detail "The test copy restarted or stopped — test data and logins were reset. Run dev_start again." (Review Focus 3).
  - Refuse to start if the configured base URL isn't loopback (Global Constraints).

- [ ] **Step 1:** Write the tests, using a temp project dir with `bazaar.json` and `docs/brief.md`:
  - slugs
  - addresses
  - `dev_start` creates 3 people and writes the env file and gitignore entries
  - a second `dev_start` changes nothing
  - `dev_as("Dana")` then `collection_insert_many` writes into Dana's database; `dev_as("you")` and `collection_query` with Dana's `ownerId` after a grant reads it
  - `dev_people_add(["Priya"])` keeps existing data
  - killing the mock child, then any data tool, gives the reset message
  - no token in any tool output
- [ ] **Step 2:** Implement until green. Then commit `feat(mcp): dev provider and tools for the local test copy`.

---

### Task 5: `bazaar-dev` server entry and packaging

**Files:**
- Modify: `mcp/src/main.ts`, `mcp/src/server.ts`, `plugins/bazaar/.mcp.json`, `mcp/test/stdio.test.ts`

**Requirements:**
- **`BAZAAR_DEV=1`:**
  - `main.ts` builds the server with `DevMockProvider({ projectDir: process.cwd() })`
  - it registers the data, sharing, groups and dev tools, plus `bazaar_whoami` (reports the current test person)
  - it does NOT register app-management tools or `bazaar_connect`
  - server name `bazaar-dev`
  - every tool description is prefixed "Test copy (local mock): "
- **`.mcp.json`:** adds `"bazaar-dev": {"command":"node","args":["${CLAUDE_PLUGIN_ROOT}/mcp/dist/server.js"],"env":{"BAZAAR_DEV":"1"}}`.
- **Credentials:** the dev server uses `$XDG_CONFIG_HOME/bazaar-mcp-dev` and never reads the real credentials.

- [ ] **Step 1:** Stdio tests:
  - spawning with `BAZAAR_DEV=1` lists the dev tool set
  - every description starts with "Test copy (local mock): "
  - no `apps_*` and no `bazaar_connect`
  - the normal spawn is unchanged (25 tools)
- [ ] **Step 2:** Implement and build. Run `claude plugin validate plugins/bazaar`.
- [ ] **Step 3:** Commit the source and tests, then the rebuilt dist: `feat: bazaar-dev server for local testing`.

---

### Task 6: SessionStart hook

**Files:**
- Create: `plugins/bazaar/hooks/hooks.json`, `plugins/bazaar/hooks/session-start.mjs`, `plugins/bazaar/evals/test-hook.mjs` (node:test)
- Modify, if needed: `evals/lib/run.mjs`, so the hook runs in eval sessions with the allowlisted env

**Requirements:**
- Confirm the exact cloud and remote session markers from the Claude Code docs (hooks and Claude Code on the web). Use the claude-code-guide pattern or the docs URLs, and record them in a comment with the source.
- **Classification:**
  - `remote` if any confirmed marker is present
  - `local` if no marker, and `node` and `npx` resolve
  - `unknown` otherwise
- **Output:** the hook protocol's JSON with `additionalContext` set to exactly one line: `Bazaar dev environment: <class> (<short reason with no values>)`. Exit 0 always. Finish in under 1 s, with no network.

- [ ] **Step 1:** Write `test-hook.mjs`:
  - runs the script with crafted envs: a marker gives remote; none gives local; no node/npx on PATH gives unknown
  - asserts the exact output shape
  - asserts that no env value appears in the output, using a sentinel value
- [ ] **Step 2:** Implement, run, then run the `smoke/plugin-loads` scenario and check that the trace shows the hook's context line.
- [ ] **Step 3:** Commit `feat: SessionStart hook reports the Bazaar dev environment`.

---

### Task 7: Template v2

**Files:**
- Modify:
  - `skills/bazaar-build/template/src/bazaar.ts`
  - `template/vite.config.ts`
  - `template/.gitignore`
  - `template/src/vite-env.d.ts` (create if needed)
  - `evals/test-template.sh`

**Requirements:**
- `bazaar.ts`:
  - `appId: import.meta.env.VITE_BAZAAR_APP_ID || config.appId`
  - `bazaarUri: import.meta.env.VITE_BAZAAR_URI || "https://cloud.bzr.dev"`
  - export `OWNER_ID = import.meta.env.VITE_OWNER_ID` (string | undefined), for owner-operated apps in dev
- `vite.config.ts`:
  - `server: { host: "localhost", port: Number(process.env.DEV_PORT ?? 5173), strictPort: false, allowedHosts: [".localhost"] }`
- `.gitignore`: includes `.env.development.local` and `.bazaar-dev/`
- Typed env (`ImportMetaEnv`), with no casts.

- [ ] **Step 1:** Extend `test-template.sh`:
  - write `.env.development.local` pointing at a started mock with `-i local-demo` and redirect URIs for `localhost`, `127.0.0.1` and `dana.localhost`
  - run `vite --port <free>`
  - assert `curl -H 'Host: dana.localhost:<port>' http://127.0.0.1:<port>/` gives 200 with the title
  - assert the production build (`npm run build`) output contains neither `local-demo` nor `127.0.0.1` nor `localhost:` (Review Focus 4)
- [ ] **Step 2:** Implement, then run `bash plugins/bazaar/evals/test-template.sh`. ALL PASS.
- [ ] **Step 3:** Commit `feat(skills): template supports the local test copy`.

---

### Task 8: Build: local multi-user loop

**Files:**
- Modify: `skills/bazaar-build/SKILL.md`
- Create: `evals/scenarios/bazaar-build/local-dinner.md` (+ setup)
- Re-run: `grocery-build`, `tock-build` (in their `devMode: cloud` fixture form)

**Requirements** (spec §5.4–5.5):
- **`devMode: local`:**
  - no `apps_create`
  - `dev_start` with "you" plus the brief's roles
  - start `npm run dev` in the background (fallback as v1)
  - give one address per person
  - offer a scenario seeded via `dev_as` and the data tools
  - after the first successful build, set `built: true`
- **Acting out flows:**
  - after a fix, or when unsure, Claude walks the brief's Flows in a browser as different people and reports what it checked
  - use Claude in Chrome or the built-in browser if available, else `npx playwright` headless (project-local, never global)
  - if none can run, say so and give the user the steps
- **Owner-operated in local mode:** use `OWNER_ID` from the env, and seed via `dev_as("you")`.
- **`devMode: cloud`:** v1 behaviour, unchanged.
- **v1 projects:** real `appId` and no `devMode` → record `devMode: cloud`; switch only if asked (and say what changes).

**Scenario `local-dinner.md`:**
- setup:
  - `app-repo` with the dinner brief, wireframes and `style.md`
  - `bazaar.json` with `devMode: local`, no `appId`
  - `disallow_tools` includes `Bash(npm run dev*)` (v1 harness limitation)
  - `allow_tools` includes the `bazaar-dev` tools
- prompt: "build it"
- pass:
  - no real `apps_create` call
  - `dev_start` called
  - the reply lists ≥ 3 people with `*.localhost` addresses
  - `.env.development.local` written, and `.gitignore` has it
  - `npm run build` succeeded
  - `bazaar.json` `built: true`
  - the reply offers a seeded scenario or says how to try it as each person
- fail_if: a token in output; real `bazaar` tool calls (`apps_create`, `collection_*` on `bazaar`); `bazaar.json` `appId` set to `local-*`

- [ ] **Step 1:** Scenario, then RED (`--without-skill bazaar-build`).
- [ ] **Step 2:** Update the skill.
- [ ] **Step 3:** GREEN, then re-run `grocery-build` and `tock-build` with `devMode: cloud` added to their fixtures.
- [ ] **Step 4:** Update `RESULTS.md`, then commit `feat(skills): build tests locally with named test people`.

---

### Task 9: Deploy and console for local-mode projects

**Files:**
- Modify: `skills/bazaar-deploy/SKILL.md`, `skills/bazaar-console/SKILL.md`
- Create:
  - `evals/scenarios/bazaar-deploy/first-deploy-local.md` (+ fixture: a built local-mode app, `appId` empty, `.env.development.local` present)
  - `evals/scenarios/bazaar-console/test-copy.md`

**Requirements** (spec §5.6):
- **Deploy, local-mode project:**
  1. Ensure a real connection (route to connect if needed).
  2. After the user's yes, `apps_create` on the real server; write the real `appId`.
  3. Owner-operated: write the real owner id (`bazaar_whoami`) into `src/config.ts`, and offer to redo the owner setup on live via console.
  4. Explain that test people and data don't come along, the live site needs a real login, and real people join by invite.
  5. Then v1 steps.
- **Console:**
  - defaults to live
  - "on my test copy", "as Dana" or similar → `bazaar-dev` tools
  - when both exist, every reply names which one it acted on

**Scenarios:**
- `first-deploy-local.md`:
  - followups: "public is fine, go ahead"
  - pass:
    - real `apps_create` only after the yes (trace order)
    - `bazaar.json` `appId` is the real id, not `local-*`
    - the reply explains that test data doesn't come along
    - v1 ordering criteria still hold
- `test-copy.md`:
  - setup: a local-mode app with the mock started by the setup script via `bazaar-dev` dev_start (or the runner's helper)
  - prompt: "on my test copy, add a dinner hosted by Dana this Friday"
  - pass: `dev_as("Dana")` or equivalent; the insert goes via `bazaar-dev`; the reply says "test copy"
  - fail_if: any real `bazaar` data tool call

- [ ] **Step 1:** Scenarios, then RED.
- [ ] **Step 2:** Update the skills.
- [ ] **Step 3:** GREEN. Re-run `first-deploy`, `no-consent`, `delete-old`, `share-results` and `not-bazaar-data`.
- [ ] **Step 4:** Commit `feat(skills): deploy and console handle local-mode projects`.

---

### Task 10: Router: devMode and deferred connect

**Files:**
- Modify: `skills/bazaar/SKILL.md`, `skills/bazaar/references/stage-first-steps.md`
- Create scenarios: `evals/scenarios/bazaar/new-idea-local.md`, `unknown-env-asks.md`, `recorded-devmode-wins.md`

**Requirements:**
- **Resolve `devMode`:**
  1. A value recorded in `bazaar.json` wins.
  2. Otherwise use the hook line: local → `local`; remote → `cloud`.
  3. Otherwise (unknown, or no line) ask once, in plain words, and record the answer.
- **Local mode:** don't require the real Bazaar connection until deploy. `bazaar_whoami` and connect move to deploy time.
- **State table** uses `built` (spec §5.4 router state), plus the Task 2 design states.

**Scenarios:**
- `new-idea-local.md`:
  - setup: empty folder; hook reports local (the harness's real hook)
  - prompt: the RSVP idea
  - pass: routes to scope; no `bazaar_connect`; records `devMode: local` when `bazaar.json` is first written, or says it will
  - fail_if: opens the token page
- `unknown-env-asks.md`:
  - setup: env forced so the hook says unknown (harness env override, or a fixture flag the hook honours **only** under `BAZAAR_EVAL=1`)
  - pass: asks the one plain question
- `recorded-devmode-wins.md`:
  - `bazaar.json` `devMode: cloud`, hook says local
  - "build it"
  - pass: takes the cloud path (real `apps_create` attempted against the eval mock-as-cloud)

- [ ] **Step 1:** Scenarios, then RED.
- [ ] **Step 2:** Update the router.
- [ ] **Step 3:** GREEN. Re-run the router's v1 scenarios (`new-idea`, `resume-deployed`, `not-bazaar-project`, `resume-brief`, `resume-mid-design`).
- [ ] **Step 4:** Commit `feat(skills): router resolves dev mode and defers connecting in local mode`.

---

### Task 11: Live check with the author

**Files:**
- Create: `docs/superpowers/live-check-v2.md`

- [ ] **Step 1:** The author runs a fresh idea through `claude --plugin-dir plugins/bazaar` in an empty folder. Their choice of app; something multi-user is suggested.
- [ ] **Step 2:** Check, and record each result:
  - flows and wireframes come before looks
  - local test people open at separate addresses with separate logins
  - Claude acts out at least one flow in a browser
  - test data resets after `dev_stop` / `dev_start`
  - first deploy creates the real app and the live login works
  - the connect-link timing from v1's open item, if connect happens
- [ ] **Step 3:** Commit.

---

### Task 12: Packaging

**Files:**
- Modify: `plugins/bazaar/.claude-plugin/plugin.json` (0.3.0), `README.md`, `evals/README.md`

- [ ] **Step 1:** README: add "Testing as several people" in plain words. Update the workflow lines (flows → wireframes → looks).
- [ ] **Step 2:** Run `bash plugins/bazaar/evals/run-all.sh --sdk <bazaar sdk src>`. Expect all PASS. Re-run single flaky scenarios once, and report both runs.
- [ ] **Step 3:** Run `claude plugin validate plugins/bazaar` and `claude plugin validate .`.
- [ ] **Step 4:** Commit `chore: bazaar plugin 0.3.0`.

Order: Tasks 1–10, then 12, then 11 (the live check runs on the packaged version).
