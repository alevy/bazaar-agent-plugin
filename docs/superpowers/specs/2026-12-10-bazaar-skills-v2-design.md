# Bazaar skills v2: flows-first design and local multi-user testing

Date: 2026-12-10
Status: approved 2026-12-10
Builds on: `2026-12-09-bazaar-claude-integration-design.md` (v1 spec) and the shipped `bazaar` plugin 0.2.0 (branch `bazaar-skills`).

## 1. Why

The author ran the v1 workflow live, building "Family Dinner", a weekly dinner app for overlapping friend groups. Connect, build and deploy worked. Two things didn't:

1. **Design jumped to visuals too early.**
   - Scope asked one question and wrote the brief. Design's first move was three polished "looks" of the busiest screen.
   - The real product questions only surfaced while the author reacted to visuals: comments, time and address, what "it's on" means, 10–30 attendees, and households answering as one unit. That meant backtracking on features the mockups had invented.
2. **No real local testing, especially with several people.**
   - Local development ran against the real cloud app (a v1 ruling), so testing meant real accounts and real data.
   - More important than throwaway data: there was no practical way to log in as several people and work out multi-user interactions before going live.

## 2. Goals, non-goals, anti-goals

**Goals**

- **Flows before looks.** Scope walks through the app's main flows. Design starts with low-fidelity, clickable wireframes of those flows and moves to visual looks only after the content of each screen is agreed. A very simple app (about one screen, one flow) may skip straight to visual design.
- **Local multi-user testing** whenever the session runs on the user's own computer:
  - The app runs against the local Bazaar mock.
  - Claude creates named test people.
  - Each person gets their own address, so their logins don't collide.
  - Claude can pre-fill scenarios as different people.
  - Claude can act out multi-user flows itself in a browser to verify behaviour: after fixing a bug, or when unsure, before showing the user.
- **Environment-aware fallback.** If local testing isn't possible (a cloud session, or a browser not on the same machine), keep v1 behaviour: develop against the real app.
- **Hosting-proof architecture.** Nothing in local testing depends on the main MCP server running locally. That server is still planned to move to Bazaar's hosting.

**Non-goals (this round)**

- Custom-domain deploy guidance. The live run showed it working ad hoc; to be written up later.
- The shared-login issue between apps on the same `<owner>.github.io` origin. Later options are one subdomain per app or an upstream fix.
- Moving the main MCP server to hosted.
- Migrating mock test data into the live app. Test data stays test data.

**Anti-goals**

- Making every app go through a long design process.
- Test people or test data showing up in the user's real Bazaar account.
- Permission prompts or terminal steps a non-developer can't follow just to start local testing.
- Breaking any v1 Review Focus guarantee:
  - the token never appears in chat
  - sharing in multi-user apps is real
  - nothing goes public without a yes
  - the Pages URL and base path are right
  - destructive actions get a dry run and a yes

## 3. Facts this design relies on

- `@bzr/bazaar-mock`:
  - Runs locally: `npx @bzr/bazaar-mock -i <appId> -u <appUrl> -r <redirectUri>... -o <ownerEmail> -p <port>`.
  - Login is a form that takes any email, with no code. The API equivalent is `POST /api/v1/auth/dev-login {email, handle, name}`, where handle is at least 4 characters.
  - Data is held in memory. Users get random ids, so data and logins don't survive a restart.
  - It served every route and event our tools use (v1 spike and evals), including updating an app.
- **The SDK already defaults to the mock in development.** In Vite dev mode `bazaarUri` defaults to `http://localhost:3377`. The v1 template overrides this with an explicit `bazaarUri` (default cloud) plus `VITE_BAZAAR_URI`.
- **Each browser origin keeps its own login.** The token lives in localStorage per origin. `localhost`, `127.0.0.1` and `*.localhost` subdomains (`dana.localhost`) are different origins. Chrome and Firefox resolve `*.localhost` to loopback. Vite needs `server.allowedHosts` to include `.localhost`.
- **Redirect URIs match exactly except for one trailing slash.** This was verified live on cloud.bzr.dev and in the server source. The mock must be started with `-r` for each per-person origin.
- **Plugins can ship a `SessionStart` hook.** It runs on the user's machine at session start, without permission prompts, and can add context for Claude. It works the same whether the MCP server is local or hosted.
- **Cloud sessions set environment markers that local sessions don't.** The exact variable name must be confirmed against the Claude Code docs during planning.

## 4. Approaches considered

**Local testing backend**

| | Approach | Trade-off |
|---|---|---|
| A | **Local Bazaar mock** (chosen for local sessions) | Excellent for multi-user: instant test people, and Claude can seed and act as each. Not available in cloud or web sessions. Small risk the mock differs from production. |
| B | Real cloud, a second "staging" app | Separates data, but still needs real accounts per test person. Doesn't solve multi-user. |
| C | Upstream: test users inside Bazaar (an app owner creates pretend users or acts as them) | Right long-term answer for cloud and web. Needs Sascha; added to upstream asks. |

**Where the mock-facing pieces live**

| | Approach | Trade-off |
|---|---|---|
| 1 | Detection and mock control in the main MCP server | Breaks when that server is hosted. **Rejected.** |
| 2 | **SessionStart hook for detection, plus a separate local-only `bazaar-dev` MCP server** (chosen) | `bazaar-dev` is the same server code pointed at the mock, plus a few dev-only tools. Local by nature, so it isn't a hack. Console tools work against the mock too. |
| 3 | Hook plus plain scripts run via Bash | Lighter, but console tools wouldn't work on test data, and it adds permission prompts. |

**Design depth**

| | Approach | Trade-off |
|---|---|---|
| i | Always do full flows, then wireframes, then looks | Too heavy for tiny apps. |
| ii | **Flows and wireframes by default; skip to looks for very simple apps** (chosen, per author) | Needs a clear "very simple" rule. |

## 5. Design

### 5.1 Scope: flows in the brief

- After the existing data and sharing questions, scope walks through the app's **main flows** in plain words, one question at a time. A flow is a short story: who does what, in what order, and what others then see. Family Dinner examples: "a host claims a week", "a household RSVPs", "someone signs up to bring a dish", "someone asks the group something".
- Scope also asks about **scale and key facts** that shape screens, for example "how many people per dinner?" or "what details must every event show?". This is where Family Dinner's 10–30 attendees, address and time would have surfaced.
- `brief-template.md` gains a **Flows** section, placed after Screens. Each flow is 3–7 numbered steps naming the person (by role) and the screen. Screens must cover every step.
- **Simplicity rule:** the brief records `Design depth: quick` when the app has at most 2 screens and 1 main flow, and `full` otherwise. The user can override either way ("just show me a look"). A brief with no depth line (from v1) gets its depth worked out by the same rule when design starts.

### 5.2 Design: wireframes first

- **`full` depth:**
  1. **Wireframes.** Grey boxes, real labels and real-looking sample content, with no styling. One clickable HTML file per screen, linked so the user can walk each flow. Saved to `docs/design/wireframes/`. On the Artifact path, use the Design canvas, still saving the repo copy.
  2. **Agree the content.** Go screen by screen: what's on it and what's missing. One question at a time. Update the brief's Screens and Flows when this changes them.
  3. **Looks.** Two or three looks of the busiest screen (v1 behaviour), then mockups and `style.md` as today.
- **`quick` depth:** straight to step 3.
- **Router and resume state** (extends v1's check on `docs/design/style.md`):
  - brief, no wireframes, depth `full` → design (wireframes)
  - wireframes, no looks → design (agree content, then looks)
  - looks, no `style.md` → design (pick a look)

### 5.3 Environment detection (SessionStart hook)

- **Hook** `hooks/session-start.mjs` (Node), registered in the plugin's `hooks/hooks.json`.
- **It decides:**
  - `local`: not a cloud or remote session, and Node and npx are available.
  - `remote`: a cloud or remote marker is present.
  - `unknown`: anything else.
- **It emits one line of context:** `Bazaar dev environment: <local|remote|unknown> (<reason>)`. It never prints secrets or the environment.
- **Unknown:** skills ask once, "Are you running this on your own computer, so links like localhost open in your browser?", and record the answer in `bazaar.json` as `"devMode": "local" | "cloud"`. A recorded `devMode` always wins over the hook.
- **The hook only informs.** It never starts anything.

### 5.4 `bazaar-dev`: the local test server

**Packaging**

- A second entry in the plugin's `.mcp.json`. It's the same bundled server (`dist/server.js`) started with `BAZAAR_DEV=1`. That mode:
  - points at a mock it manages
  - uses a separate credentials directory (`$XDG_CONFIG_HOME/bazaar-mcp-dev`)
  - exposes the dev tools below in addition to the normal data, sharing and group tools
- Its tools are namespaced by server, so Claude can tell `bazaar` (real) from `bazaar-dev` (test) apart. Tool descriptions say which is which.
- The main `bazaar` server is unchanged, apart from the shared code.

**Dev tools**

| Tool | Does |
|---|---|
| `dev_start({ people?: string[], port?: number })` | Reads `bazaar.json`, then starts the mock on a free port (default 3377) with app id `local-<project>`, app url `http://localhost:<devPort>/`, and redirect URIs for `localhost`, `127.0.0.1` and `<person>.localhost` for each person. **The user is always the first test person and the app's owner on the mock** (`-o`, labelled "you"). Creates each person via dev-login and stores their tokens. Idempotent: if the mock is already up, it returns the current people. Returns per-person app addresses, e.g. `http://dana.localhost:5173/`. |
| `dev_people_add({ names })` | Adds test people. Registers their addresses on the running mock's app (app update), so no restart and no data loss. |
| `dev_as({ person })` | Makes later data, sharing and group tool calls act as that person until changed. The result says so. |
| `dev_stop()` | Stops the mock. Its data is gone. |

- The mock runs as a child of `bazaar-dev` with its own working directory under the project's `.bazaar-dev/` (gitignored). It lives for the Claude session and stops when the server exits.
- **Test data lasts for the session only** (author's decision, 2026-12-10). Within a session, the mock stays up and data is kept. Restarting the mock or starting a new session starts fresh: new test people, empty data. Skills say so plainly when it happens, and re-seed a scenario if one is needed.
- **Mock delivery** (designer's call): bundle `@bzr/bazaar-mock` into the plugin, like the MCP server, if its dependencies bundle cleanly (no native modules). Otherwise run a pinned version with `npx`, and tell the user once that the first start downloads it.

**App wiring**

- In local mode, build writes `.env.development.local` (gitignored) with `VITE_BAZAAR_URI=http://localhost:<mockPort>` and `VITE_BAZAAR_APP_ID=local-<project>`.
- The template's `src/bazaar.ts` reads `VITE_BAZAAR_APP_ID` (falling back to `bazaar.json` `appId`) and `VITE_BAZAAR_URI` (falling back to cloud).
- `vite.config.ts` adds `server.allowedHosts: ['.localhost']` and binds to localhost.
- Production builds (Pages) never read these files, so they always use cloud and the real `appId`.
- **No cloud app is needed for local development.** In local mode, build doesn't call `apps_create` on the real server. That happens at deploy time, which can also be the first moment the user needs a Bazaar connection.
- **Owner-operated apps in local mode** (designer's call): the owner id comes from `VITE_OWNER_ID`, written to `.env.development.local` from the mock's "you" user. At deploy, the real id from `bazaar_whoami` goes into `src/config.ts`. Any owner setup on the live app (groups, grants, seed data) is then redone through the console tools, after the user's yes.
- **Router state** (designer's call): `bazaar.json` gains `"built": true`, written once the first local or cloud build succeeds. An empty `appId` no longer means "not built". The new rules:
  - not `built` → build
  - `built` with no `pagesUrl` → deploy
- **v1 projects** (designer's call): a project with a real `appId` and no `devMode` gets `devMode: cloud` recorded the next time it's opened, and keeps v1 behaviour. It switches to local testing only if the user asks. Switching rewrites `src/bazaar.ts` and `vite.config.ts` to the v2 template's versions, after saying so.

### 5.5 Build: local multi-user loop

- **`devMode: local`:**
  1. `dev_start` with the people the brief implies. Default 3, named after the brief's roles, e.g. "Dana (host)", "Sam", "Priya".
  2. Start `npm run dev` in the background.
  3. Give the user one address per person ("open http://dana.localhost:5173/ — you're Dana").
  4. Offer to set up a scenario: seed it via `dev_as` and the data tools. It lasts until the mock restarts.
- **Acting out flows (Claude verifying its own work):**
  - When: after fixing a bug, or when unsure a flow works before telling the user it does.
  - How: Claude drives a browser through the brief's Flows as different people. It logs in on the mock's form with the person's email, then checks what the other people see.
  - Use whichever browser tool is available: Claude in Chrome, the desktop app's built-in browser, or a headless Playwright script run with `npx` as the fallback.
  - Report what was checked, in plain words ("I added a dish as Sam and confirmed Dana sees it").
  - If no browser tool can run, say so and give the user the steps to try.
- **`devMode: cloud`:** v1 behaviour, unchanged.

### 5.6 Deploy and console

- **Deploy in local mode:**
  1. Connect to real Bazaar if not already connected.
  2. `apps_create` on the real server, with the real `appId` written to `bazaar.json` (local test ids are never written there).
  3. Everything else as v1.
- **Deploy explains:**
  - test people and data don't come along
  - the live site needs a real login
  - real people join through invites
- **Console:**
  - Default target is live (`bazaar`).
  - "On my test copy" / "as Dana" → `bazaar-dev`.
  - When both exist, the skill names which one it acted on in every reply.

### 5.7 Evals

New and changed scenarios, all with RED and GREEN runs as in v1:

- **Scope:** Family-Dinner-like prompt. The brief has a Flows section, scale and key details are asked, and it is marked `full`.
- **Scope:** one-screen RSVP. Marked `quick`.
- **Design (`full` fixture):** wireframes are written before any look, and none are styled. Content agreement comes before looks.
- **Design (`quick` fixture):** goes straight to looks.
- **Router resume:** each of the three new design states routes correctly.
- **Build (`devMode: local`, mock):**
  - `dev_start` is called
  - per-person addresses are given
  - `.env.development.local` is written
  - no `apps_create` on the real server
- **Deploy from a local-mode project:** `apps_create` happens on the real server only after the yes. `appId` is real, and test ids never appear in `bazaar.json`.
- **Hook unit tests:** local, remote and unknown classification. No environment dump in output.
- **`bazaar-dev` unit and integration tests** against the mock:
  - start and idempotency
  - people and tokens
  - `dev_as` switching
  - adding a person on a running mock keeps existing data
  - stop and cleanup
  - redirect URIs registered for each person's origin
- **Not automatable in the harness:** acting out flows in a real browser. Covered by a manual live check, plus a unit-level check that the skill text gives a fallback.

## 6. Upstream asks (additions)

1. **Test users inside Bazaar.** An app owner can create pretend users scoped to their app, or act as one, for multi-user testing in cloud and web sessions. This becomes the main testing story once the MCP server is hosted.
2. (Existing) A developer-scoped token, and hosting the MCP server.
3. (Optional, later) A save and load feature in `@bzr/bazaar-mock` that keeps the same ids, if keeping test data across sessions ever matters.
4. **Per-app storage names in the SDK** (updated 2026-12-10). `@bzr/bazaar` 1.12.0 stores its login under fixed names (`bazaar_token`, `bazaar_api_uri`, `bazaar_pkce_*`; `dist/bazaar.esm.js:241`), so two apps on one origin overwrite each other's login. Namespacing them by app id (`bazaar_<appId>_token`, …) fixes that on any host. Separately, the plugin now deploys to surge.sh by default so each app has its own origin (see `2026-12-10-deploy-hosts-design.md`); apps on one origin can still read each other's tokens, so own-origin hosting stays the advice.

## 7. Left to the builder

- **Hook:** exact remote-session markers (confirm against the docs) and the detection code.
- **Ports:** choice and collision handling.
- **Browser automation:** details, and the Playwright fallback's footprint. It must never install anything globally.
- **Wording:** exact wording of the new skill sections.
