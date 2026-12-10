# Bazaar × Claude integration — design

Date: 2026-12-09
Status: approved 2026-12-09

## 1. Intent

Help people build, ship and run [Bazaar](https://bzr.dev) apps with Claude, from first idea to a live app that keeps getting improved.

Bazaar is a backend-as-a-service where each user owns their own database. The app is a static frontend built on the `@bzr/bazaar` SDK. The integration should make that model easy for people who are not professional developers.

**Target user (persona):** Aaron. He studied econ, used to be a CEO and is now a project manager. He has picked up some technical skills: he can build simple Python apps with help, and with Claude he builds useful things on his own. He can approve what Claude does and follow along, but he can't write it himself. Developers who are new to Bazaar are a secondary audience and should never be slowed down by the hand-holding.

**Why now:** Bazaar's `/build-with-ai` page promises "llms.txt, templates and an MCP server: coming soon". This project is that. The author co-founded Bazaar, and Sascha, who runs it now, is a close friend. Server-side support can therefore be added upstream later, but v1 must work against today's hosted Bazaar with no server changes.

## 2. Goals, non-goals, anti-goals

**Goals**
1. **An end-to-end workflow** in Claude Code, covering:
   - scoping and brainstorming the app
   - visual design using Claude's design artifacts
   - building on Bazaar correctly
   - deploying to GitHub Pages
   - iterating on and debugging the live app later
2. **Creating Bazaar apps from Claude.** No trip to the dashboard and no copying app IDs or redirect URIs back into Claude. This is the *primary* job of the MCP server.
3. **An owner's / developer's console**: inspect, seed, edit and export your own data in any app, and manage the permissions and share links you have granted. This serves two uses:
   - **Owner-operated apps**: one owner holds the real collection and others get scoped permissions. Examples are an experiment, a survey, an RSVP page or a personal blog. Claude replaces the admin UI the app would otherwise need. The build workflow should suggest this pattern when it fits.
   - **Debugging multi-user apps**: looking at the developer's own data and grants.
4. **One MCP server whose hosting can change.** It runs locally now and can later be hosted, most likely mounted inside the Bazaar server, without changing its tools.

**Non-goals**
- Only supporting owner-operated apps. The workflow builds any kind of Bazaar app.
- Running in claude.ai chat in v1. Chat can't run local MCP servers, builds or deploys. A hosted MCP server later can bring the console to chat.
- Supporting hosts other than GitHub Pages in v1.
- Self-hosted Bazaar in v1. The base URL should be configurable, but only cloud.bzr.dev is tested.

**Anti-goals** (failure even if it technically works)
- **Reading other users' private data**, or anything that looks like it. The console acts only as the signed-in user, with exactly their permissions.
- **Encouraging a custom backend.** Bazaar apps are static and share data through permissions and share links.
- **Steps Aaron can't follow.** Examples: "open devtools and find the JWT" with no guidance, or instructions that assume a terminal.
- **Credentials in the conversation.** Tokens are entered through a local page and never pasted into the chat or echoed back.
- **Granting permissions silently.** Every grant or share link Claude creates is shown to the user. This matches the existing Bazaar starter prompt.

## 3. Constraints and facts (from reading the docs and `bzr-sys/bazaar` source)

- **SDK:** `@bzr/bazaar` (`BazaarApp`)
  - **Collections:** `getAll`, `getPage`, `getOne`, `insertOne`, `updateOne`, `replaceOne`, `deleteOne`, `deleteAll`, subscriptions.
  - **Permissions:** `create`, `list`, `delete`, links, granted, groups.
  - **Files** (beta, at most 10 MB).
  - **Contexts** via `createContext({ ownerId })`.
- **Data API transport:** Socket.IO, plus `/sdk-api/v1` REST. Authentication is an **app-scoped OAuth2 access token**. On the hosted service these last 365 days (24 hours in non-prod). Bazaar is the OAuth2 provider (`@node-oauth/oauth2-server`).
- **Dashboard API** (`/api/v1`, undocumented, used by the Vue frontend):
  - **Auth:** a **dashboard JWT** sent as `Authorization: Bearer`. It is issued at login, expires after 30 days, and the frontend keeps it in `localStorage["token"]` on cloud.bzr.dev. It is revoked when the user logs out everywhere (`tokenVersion`).
  - **Apps:** `POST /api/v1/apps` takes `{ name, url, redirectUris, orgId?, feePercent? }` and returns `{ id, ... }`. Alongside it are `GET /`, `GET|PUT|DELETE /:appId`, and transfer and listing routes.
  - **OAuth:** `POST /api/v1/oauth2/authorize` is authenticated with the dashboard JWT and issues an authorization code for an app. `POST /api/v1/oauth2/token` exchanges the code for an app token; it accepts only `application/x-www-form-urlencoded`.
  - **Databases:** `GET /api/v1/databases` lists them, and `GET /api/v1/databases/:name` downloads one.
- **Data model:** each user's data for an app lives in their own database. A token sees only what its user can see:
  - their own database
  - data shared with them
  - databases they administer: their teams', their orgs', and the app's own database (owned by the app's team, whose admins are the app's owners)
- **Claude surfaces:**
  - Claude Code plugins (skills plus local MCP) work in the CLI, the desktop app and cloud sessions on claude.ai/code. Cloud sessions need the plugin added to the claude.ai account.
  - claude.ai chat loads skills and *remote* MCP only.
  - **v1 targets the Claude desktop app** (local sessions), plus the CLI for developers. No terminal is required for Aaron. *(Decided.)*
  - Claude Code on the web (cloud sessions) is **best-effort and a documented limitation** in v1. The known problems are:
    - Node may not be available for the stdio server.
    - Tokens may not persist between sessions.
    - There's no reachable `localhost` for previews.
    - GitHub access is limited to the session's repo.
  - Most of these go away once the MCP server is hosted inside Bazaar (§6).
- **No admin or management API is documented.** Everything in the dashboard API section above is reverse-engineered, and Bazaar may change it. Keep every call to it in one module.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Skills plus a **local MCP server** using credentials the user copies | Buildable now with no Bazaar changes. Named tools give readable approval prompts. Works in Claude Code only. |
| B | Skills plus a **hosted MCP server** using Bazaar OAuth | Works in claude.ai chat too, with a real login. Needs a non-app-scoped developer token, so it needs Bazaar changes. |
| C | Skills plus a **`bzr` CLI** instead of MCP | Humans can use it directly and it could go upstream into `npx bzr`. Approving raw shell commands is murkier for Aaron. Claude Code only. |

**Chosen: A now, built so it becomes B later**, as the author proposed. It is one MCP server whose tools stay the same while its transport (stdio now, streamable HTTP later) and auth (pasted token now, OAuth from Bazaar later) can be swapped. C is not built, but the Bazaar client library is kept separate, so a CLI could wrap it later.

## 5. Design

### 5.1 Packaging

- **What ships:** a Claude Code plugin named `bazaar`, published from a plugin marketplace repo. It contains the skills (§5.3), the MCP server (§5.2) and a few slash commands that start workflow stages.
- **Install paths:**
  - Desktop app or CLI: add the marketplace, then install.
  - Cloud sessions: add the plugin at claude.ai/customize/plugins.
  - The README gives Aaron-level install steps for both.
- **Upstream:** the eventual home is the `bzr-sys` org on GitHub, with the plugin linked from `/build-with-ai`. Until then it lives in the author's repo.

### 5.2 MCP server (`bazaar-mcp`)

- **Language and build:** TypeScript on Node 20+. Reuses `@bzr/bazaar-types` where possible.
- **Layers:**
  1. **`bazaar-client`**: the only module that knows Bazaar's wire formats, both the dashboard REST API and the data API. It has no MCP dependency.
  2. **Auth providers**, behind an interface with two methods:
     - `getDashboardToken()`
     - `getAppToken(appId)`
  3. **MCP tools**: thin wrappers over `bazaar-client`.
  4. **Transports:** stdio (v1) and streamable HTTP (later). Both are selected at startup.

**Auth in v1 (`PastedTokenProvider`):**
- **The one credential:** the user's **dashboard JWT**.
  - **The token never enters the chat** *(decided)*. The `bazaar_connect` tool takes no token argument. It starts a short-lived page on `127.0.0.1` with:
    - a random port
    - a one-time path token
    - one paste box
    - copy instructions for Chrome, Safari and Firefox
  - The tool opens that page in the user's browser and waits until the token is submitted or a timeout passes.
  - Before storing the token, the server checks it with a call to the dashboard API. It reports only "connected as <name>" back to Claude.
  - The `bazaar-connect` skill tells the user what to expect and never asks them to paste the token into the conversation.
  - Storage is the builder's choice, but the token must live outside any repo, be readable only by the user, and never be echoed into the conversation.
- **App tokens:** the provider gets them by calling `oauth2/authorize` with the dashboard JWT, then `oauth2/token`, and caches the result per app.
  - **Verify first (spike, §7):** check whether PKCE or the redirect-URI rules block this. Fallback: the user submits an app token from their running app's local storage. It goes through the same local paste page, never the chat.
- **Expiry:** when the dashboard JWT expires (30 days), tools return a clear "reconnect" error and the skill guides the user through reconnecting.
- **Which apps the console works on** *(decided in conversation)*: apps the user owns or administers, which is the set `apps_list` returns. It does not act on third-party Bazaar apps the user merely uses.
- **Redirect URIs for getting app tokens** *(designer's call)*: the provider uses a redirect URI already registered on the app, since it reads the code from the `authorize` response rather than following the redirect. If the spike shows a dedicated URI is required, the server adds it only after telling the user what it's adding and why. It never changes an app's config silently.
- **Later (`BazaarOAuthProvider`):** used once Bazaar offers a developer-scoped OAuth grant, for example a scope on a first-party client. The hosted server then signs users in through normal MCP OAuth.

**Tools.** All tools take `appId` where relevant. Writes return what changed.

| Group | Tool | Notes |
|---|---|---|
| Account | `bazaar_connect`, `bazaar_whoami` | `whoami` shows the user and their orgs and teams, so Claude can pick an owner |
| Apps | `apps_list`, `apps_create`, `apps_get`, `apps_update`, `apps_delete` | `create` takes a name, URL, redirect URIs and an optional org. `update` is mostly for adding redirect URIs (localhost dev, Pages URL). `delete` requires an explicit confirmation argument |
| Data | `collections_list`, `collection_query`, `collection_get`, `collection_insert_many`, `collection_update`, `collection_delete`, `collection_export` | Each data tool takes an optional `ownerId` for team, org or app databases. `query` takes the SDK filter syntax plus paging. `insert_many` is the seeding path. `export` writes JSON or CSV to a file path |
| Sharing | `permissions_list`, `permissions_grant`, `permissions_revoke`, `links_list`, `links_create`, `links_delete`, `granted_list` | Grant and link tools return a plain-language summary ("core-wg team can read and write `experiments` where …") |
| Groups | `groups_list`, `groups_create`, `groups_add_member`, `groups_remove_member` | |

- **Annotations:** tools are marked read-only or destructive, so Claude Code's approval prompts are meaningful.
- **No raw HTTP tool.** Every capability gets a named tool.
- **Deferred to after v1:** files, market, notifications, email and the "tables" API.

### 5.3 Skills (the workflow)

Each skill has its own `SKILL.md`. Shared Bazaar knowledge lives once, in reference files the skills load.

| Skill | Purpose |
|---|---|
| `bazaar` (entry point) | Routes "I want to build an app" and "help with my Bazaar app" to the right stage. Detects state: no project yet, a project without a Bazaar app, deployed, and so on. |
| `bazaar-connect` | First-run setup: checks that the plugin and MCP server are working, walks through pasting the dashboard token, checks the GitHub login (`gh auth status` or the cloud session's repo). |
| `bazaar-scope` | Brainstorms with the user what the app is for, who uses it and whose data is whose. Produces a short app brief, including a **data and sharing model**: collections, owners, the user-facing actions ("create a list", "share it with…", "see what's shared with me") and the Bazaar mechanism behind each, drawn from *Sharing patterns*. Multi-user apps are the default assumption. When the app really serves one owner, it proposes the owner-operated pattern ("you won't need an admin screen; ask me to add records"). |
| `bazaar-design` | Turns the brief into a visual direction: mockups of the key screens and a side-by-side comparison of looks. The user picks, and the chosen direction (HTML mockups plus a short style note) is saved to `docs/design/` in the repo for the build stage. *Designer's call:* use Claude's Design artifact type (claude.ai Artifacts, published from Claude Code) when the account has it. Otherwise fall back to local HTML mockups opened in the browser. Either way, the repo copy is what the build stage reads. |
| `bazaar-build` | Scaffolds and builds the app. Calls `apps_create` (with redirect URIs for `http://localhost:<port>` and the future Pages URL), writes the `appId` into config, implements the brief with `@bzr/bazaar`, and runs it locally. Holds the SDK rules (below). |
| `bazaar-deploy` | Creates or uses a GitHub repo, adds a GitHub Actions workflow that publishes to GitHub Pages, enables Pages, makes sure the Pages URL is a redirect URI (`apps_update`), pushes, and checks that the site loads and login works. |
| `bazaar-console` | Runs a live app: seeding, querying, editing, exporting, granting and revoking access, share links. States plainly that it acts only as the signed-in user. Every grant is summarized back. |
| `bazaar-debug` | Diagnoses a live app. Reads the browser console (via Claude in Chrome if available, otherwise asks for it), checks redirect URIs, app ID, permissions and filters using the console tools, and maps `BazaarError` types to causes. |

**SDK rules** (shared reference `bazaar-sdk.md`), compiled from the docs and the existing `/build-with-ai` starter prompt:
- No custom backend.
- Share only through `bzr.permissions.create` or share links.
- Use `$user` and `$now`, and know which filters apply to writes.
- Subscription limits.
- `createContext` for team, org and app databases.
- `BazaarError` handling.
- The app's database pattern for owner-run apps.
- List every grant made.

**Sharing patterns** (shared reference `bazaar-sharing-patterns.md`). `bazaar-scope` uses these to turn "people should be able to share X" into a concrete model, and `bazaar-build` uses them to implement it. Each pattern comes with the SDK calls, a UI sketch, and the mistakes to avoid. Most real apps combine several.

| Pattern | Backed by |
|---|---|
| **Private per-user data** | The user's own collections; no grants |
| **Share a thing with specific people** (view or edit) | `permissions.create` with `GranteeType.USER` and a filter on the item's id, plus an optional notification. Revoke with `permissions.delete` |
| **Share by link** (invite-style) | `permissions.links.create(template, description, limit)`, plus a link-accept screen |
| **Share with a group or team** | Groups (`permissions.groups.*`) or a team or org database through `createContext` |
| **Shared with me** | `permissions.granted.list` / `subscribe`, plus `createContext({ ownerId })` to read and write the owner's data |
| **Public read / anyone can submit** | `GranteeType.ANY` with READ, or INSERT-only (surveys, RSVPs, guestbooks) |
| **Owner-operated** | One owner's collection plus grants. Admin tasks go through `bazaar-console`, not an admin UI |

**Project conventions (v1 defaults):**
- **Stack:** Vite, a static build, and the plain-TypeScript template, unless the user or the design calls for React.
- **Config:** a `bazaar.json` (or equivalent) in the repo recording `appId`, the Pages URL and the dev port.
- **Brief and design:** `docs/brief.md` and `docs/design/` in the app repo, so later sessions (iterate and debug) have context.

### 5.4 Typical flows

**New multi-user app (the general case), for example a shared grocery list manager anyone can use:**

1. Aaron describes the app. `bazaar-scope` works out the data and sharing model with him in plain terms:
   - Each user's lists live in their own database.
   - Any user can create a list, then share it: with specific people (read-only or edit), by link, or with a group like "household".
   - Each user also sees "lists shared with me".
   - The brief records each of these actions and which Bazaar mechanism backs it (see *Sharing patterns* below).
2. `bazaar-design` mocks up the screens those actions need: my lists, a list, a share dialog (people, permission level, copy link), shared with me, and accepting a share link.
3. `bazaar-build` creates the Bazaar app and implements the screens. In-app sharing goes through the SDK as the signed-in user:
   - `bzr.permissions.create` with a notification
   - `bzr.permissions.links.create`
   - `bzr.permissions.granted.list` / `subscribe`, plus `createContext({ ownerId })`, for reading another user's shared list
   - `bzr.permissions.list` / `delete`, for showing and revoking who has access

   Two test accounts (Aaron plus a second login) are used to check sharing end to end locally.
4. `bazaar-deploy` publishes the app. It's usable by anyone with a Bazaar account.
5. Later, `bazaar-debug` handles reports like "I shared a list but my partner can't see it":
   - It inspects Aaron's own lists and grants with the console tools (`collection_query`, `permissions_list`, `links_list`).
   - It checks the code's `createContext` and filter use.
   - It reproduces the problem with the two test accounts.

   It can't see other users' data, and says so.

**New owner-operated app (Aaron, desktop app):**
1. Aaron types "I want an RSVP page for our board retreat".
2. `bazaar` routes to `bazaar-connect` on first use.
3. `bazaar-scope` produces a brief: owner-operated, with an insert-only `rsvps` collection for anyone holding the link.
4. `bazaar-design` produces mockups and Aaron picks one.
5. `bazaar-build` creates the app, builds it and runs it locally.
6. `bazaar-deploy` puts it live on Pages.
7. `bazaar-console` creates the share link, and later exports the RSVPs.

**Owner seeding (the Tock experiment case):** "Create a new experiment with these 30 PRs and give core-wg read and write."
1. `collection_insert_many` adds the PRs.
2. `permissions_grant` gives core-wg access.
3. Claude summarizes what was granted.

No "create experiment" page is needed in the app.

**Debugging:** "Users say they can't see each other's posts."
1. `bazaar-debug` checks permissions with `permissions_list`.
2. It checks how the code uses `createContext` and its filters.
3. It reproduces the problem against the developer's own data.

## 6. Future upstream asks (for Sascha)

1. **A developer-scoped, non-app token**, ideally OAuth with a scope covering app management, so the MCP server can be hosted and used from claude.ai chat.
2. **Hosting the MCP server inside the Bazaar server** at an `/mcp` endpoint.
3. **A documented, stable version** of the app-management endpoints above.
4. **Publishing `llms.txt` and the skills** from `/build-with-ai`.

## 7. Risks and the first spike

**Risks:**
- The dashboard API is undocumented and may change. This is mitigated by keeping it in one module and by the author's channel to Sascha.
- Asking Aaron to copy a token from localStorage is the weakest step for him.
- Cloud sessions are out of scope for v1 (§3), so a missing Node runtime in the cloud VM is a known limitation, not a blocker.

**Spike before planning in detail** (throwaway):
1. With a pasted dashboard JWT, call `POST /api/v1/apps` to create an app.
2. Get an app token through `oauth2/authorize` and `oauth2/token`.
3. Use it to insert and list docs in a collection from Node, either through the SDK with an injected token or through Socket.IO directly.
4. Grant a permission.

This confirms the whole auth chain and how to talk to the data API outside a browser.

## 8. Left to the builder

- **Token storage:** location and format, within the constraints in §5.2.
- **Data API client:** whether the MCP server uses `@bzr/bazaar` in Node with an injected token or its own Socket.IO and REST client.
- **Skills:** exact wording, the split into reference files, and slash command names.
- **Export:** formats beyond JSON and CSV.
- **Repos:** the marketplace repo layout and the scaffold template's contents.
- **Tests:** a test strategy for the MCP server. A suggestion is to run against `@bzr/bazaar-mock` / the mock server where possible, plus a small, manually run live test.
