# Bazaar MCP Server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first half of the Bazaar Claude Code plugin: a local MCP server that creates and manages Bazaar apps and serves as the owner's/developer's console on their own data, packaged as an installable plugin. The workflow skills come in a follow-up plan.

**Architecture:** The plugin is a TypeScript MCP server with four layers:
- `bazaar-client`: dashboard REST plus a Socket.IO data API client, and the only code that knows Bazaar's wire formats.
- Auth providers.
- MCP tools.
- The transport: stdio now, streamable HTTP later.

The dashboard JWT is captured through a one-time local paste page. App tokens come from that JWT using Bazaar's own OAuth `authorize` and `token` endpoints with PKCE. The server is bundled to one JS file that ships inside the plugin.

**Tech Stack:**
- Node ≥ 20, TypeScript, `@modelcontextprotocol/sdk`, `zod`, `socket.io-client`
- `esbuild` (bundling), `vitest` (tests)

**Spec:** `docs/superpowers/specs/2026-12-09-bazaar-claude-integration-design.md`

**Bazaar source reference:** a shallow clone of `github.com/bzr-sys/bazaar` at `/tmp/claude-1000/-home-alevy-hack-scratch-bzrai/55ac2327-2284-4e10-b77f-c82fd76a0b4a/scratchpad/src/bazaar` (read-only). Live-confirmed wire facts: `docs/superpowers/spike-findings.md`. Key files: `server/routes/api.ts` (Socket.IO event names), `server/controllers/apps.ts`, `server/controllers/oauth2.ts`, `server/middleware/auth.ts`, `sdk/src/auth/index.ts`, `sdk/src/api/connection.ts`.

## Global Constraints

- Node ≥ 20. ESM only.
- Bazaar base URL comes from env `BAZAAR_URL`, default `https://cloud.bzr.dev`. Only the hosted cloud is tested in v1.
- **No credential ever appears in tool input or output, logs, error messages, or stderr.** `bazaar_connect` takes no token argument.
- The credentials file is `~/.config/bazaar-mcp/credentials.json` (respecting `XDG_CONFIG_HOME`), with mode `0600` and its directory `0700`. It is never inside a repo.
- **One module for wire formats:** every Bazaar HTTP route and Socket.IO event name lives under `src/bazaar-client/`. Tools never build URLs or event names.
- The console acts only as the signed-in user. It works only on apps that `apps_list` returns (owned or administered).
- There is no raw HTTP or raw event tool. Every tool has a name, a zod input schema and MCP annotations (`readOnlyHint` / `destructiveHint`).
- **Destructive tools** (`apps_delete`, `collection_delete`, `permissions_revoke`, `links_delete`, `groups_remove_member`) require `confirm: true`. Without it they return a description of what *would* happen and change nothing.
- **Grants:** every grant or link tool returns a one-sentence, plain-language summary of who can now do what.
- **Redirect URIs:** the server never adds one without saying so in that same tool's output (spec §5.2).
- **Out of scope:** files, market, notifications, email, the tables API, and the HTTP transport (keep the seam, don't build it).
- **Commits:** end every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **The dashboard token expires or is revoked mid-session** (30 days, or "log out everywhere"). Every tool should return the same "Your Bazaar connection expired — run bazaar_connect again" error, not a stack trace or a raw 401. *(Task 3, Task 6 tests)*
2. **Seeding fails partway**, for example the 5th of 30 documents hits `AlreadyExists`. The user needs to know exactly which documents were inserted and which failed, and the rest should still be attempted. *(Task 8 test)*
3. **Large collections:** an unbounded `collection_query` on thousands of docs floods the context. Results are capped (default 50, max 500) and report `total` and `truncated`. Export writes to a file instead. *(Task 8 test)*
4. **The token leaks through an error path**, for example an HTTP error whose body or request echo includes the `Authorization` header or the JWT. *(Task 3 test: error messages never contain the token string)*
5. **The connect page is abandoned:** the user closes the tab or never pastes. The tool times out after 5 minutes with a clear message, frees the port, and a second `bazaar_connect` works. Wrong-path and wrong-method requests to the local page are rejected. *(Task 5 tests)*

---

## File structure

```
/                                     marketplace repo root (git init in Task 0)
  .claude-plugin/marketplace.json     marketplace listing the `bazaar` plugin
  plugins/bazaar/
    .claude-plugin/plugin.json
    .mcp.json                         runs node ${CLAUDE_PLUGIN_ROOT}/mcp/dist/server.js
    mcp/
      package.json  tsconfig.json  vitest.config.ts  build.mjs
      dist/server.js                  committed bundle (plugins don't run npm install)
      src/
        config.ts                     BAZAAR_URL, config dir
        errors.ts                     BazaarToolError, error kinds, user-facing messages
        credentials.ts                credentials file read/write
        bazaar-client/
          http.ts                     fetch wrapper: auth header, JSON, error mapping, redaction
          dashboard.ts                apps, whoami, oauth authorize/token
          pkce.ts                     verifier/challenge
          data.ts                     Socket.IO DataClient (emit + typed methods)
          types.ts                    App, Permission, Link, Group, Filter, etc.
        auth/
          provider.ts                 AuthProvider interface
          pasted-token.ts             PastedTokenProvider
          connect-page.ts             one-time local paste page
        tools/
          account.ts  apps.ts  data.ts  sharing.ts  groups.ts
          format.ts                   summaries for grants and links, result capping
        server.ts                     builds McpServer, registers tools
        main.ts                       stdio entry
      test/
        mock-bazaar.ts                starts @bzr/bazaar-mock on a free port; devLogin()
        *.test.ts
spike/                                throwaway scripts (Task 0), not shipped
docs/superpowers/spike-findings.md
```

---

### Task 0: Repo init and live spike

Throwaway. It confirms the wire details every later task depends on. Needs the human: they save their dashboard token to a file. The token never goes into the chat.

**Files:**
- Create: `.gitignore` (`node_modules`, `spike/.token`, `*.log`)
- Create: `spike/spike.mjs`, `spike/README.md`
- Create: `docs/superpowers/spike-findings.md`

- [ ] **Step 1:** In `/home/alevy/hack/scratch/bzrai`, run `git init` and commit the existing `docs/` as-is.
- [ ] **Step 2:** Ask the human to log in at cloud.bzr.dev and save `localStorage.token` into `spike/.token` themselves. Give them the console snippet `copy(localStorage.token)`, then have them paste it into the file in an editor. Never ask for it in chat.
- [ ] **Step 3: Write `spike/spike.mjs`.** It reads `spike/.token` and runs each step below, logging results with the token redacted:
  - [ ] **3a.** `GET /api/v1/apps`, to confirm auth and the list shape.
  - [ ] **3b.** Find a "who am I" route (look in `server/routes/users.ts`) that returns the user's id, name and orgs.
  - [ ] **3c.** `POST /api/v1/apps` with `{name:"bzrai-spike", url:"http://localhost:5173", redirectUris:["http://localhost:5173"]}`.
  - [ ] **3d.** Generate a PKCE verifier and challenge (S256), then `POST /api/v1/oauth2/authorize`. Mirror the form fields `sdk/src/auth/index.ts` and the frontend's authorize view send: `client_id`, `redirect_uri`, `response_type=code`, `state`, `code_challenge`, `code_challenge_method`. Record `data` and `redirectURL`.
  - [ ] **3e.** `POST /api/v1/oauth2/token` (form-encoded, `grant_type=authorization_code`, `code_verifier`) → app access token. Record the response fields, especially how the data-API URI is given (see `apiUriKeyName` in the SDK).
  - [ ] **3f.** Connect with `socket.io-client` to the data URI using `{auth:{token}}`. Emit `v1:collections:create`, `v1:collection:insertOne`, `v1:collection:getAll`, `v1:collections:list`, and `v1:permissions:create` (to `GranteeType` ANY, READ), then `v1:permissions:list`, `v1:links:create`, `v1:links:list`, and finally `v1:permissions:delete`. Record each payload and response shape, and the error shape for a duplicate insert.
  - [ ] **3g.** `DELETE /api/v1/apps/:id`.
- [ ] **Step 4:** Run `node spike/spike.mjs`. Expected: every step logs ok. If 3d or 3e fails, record why. Then try the fallback of reading an app token from a running app's localStorage, and record whether that works.
- [ ] **Step 5:** Run `npx @bzr/bazaar-mock` and repeat 3a, 3c and 3f against it. Record which routes the mock serves. This decides whether `test/fake-bazaar.ts` can be replaced by the mock in integration tests (it's preferred if it can).
- [ ] **Step 6: Write `docs/superpowers/spike-findings.md`** with:
  - every confirmed route, field and event payload and response, including the error shapes
  - how the data URI is discovered
  - the whoami route
  - whether `authorize` needs a redirect URI and which one worked
  - mock parity

  **If any finding contradicts a later task's Interfaces block, update that block in this plan before continuing.**
- [ ] **Step 7:** Commit (`spike/.token` must be ignored): `chore: spike Bazaar dashboard + data API from Node`.

---

### Task 1: MCP package scaffold, config, errors

**Files:**
- Create: `plugins/bazaar/mcp/{package.json,tsconfig.json,vitest.config.ts,build.mjs}`, `src/config.ts`, `src/errors.ts`
- Test: `test/errors.test.ts`

**Interfaces:**
- Produces:
  - `config(): { baseUrl: string; configDir: string }`. `baseUrl` comes from `BAZAAR_URL` with any trailing `/` stripped. `configDir` is `$XDG_CONFIG_HOME/bazaar-mcp` or `~/.config/bazaar-mcp`.
  - `type ErrorKind = "not_connected" | "expired" | "no_permission" | "not_found" | "already_exists" | "bad_request" | "rate_limited" | "network" | "unknown"`
  - `class BazaarToolError extends Error { kind: ErrorKind; detail?: string }`
  - `userMessage(e: unknown): string`. Maps a kind to one plain sentence. `not_connected` and `expired` both say to run `bazaar_connect`.
  - `fromBazaarErrorType(type: number): ErrorKind`. Uses the `ErrorTypes` enum values copied from `server/errors/api.ts`.

- [ ] **Step 1:** Write `test/errors.test.ts`:
  - `userMessage(new BazaarToolError("expired"))` contains `"bazaar_connect"`.
  - `fromBazaarErrorType` maps each of `NoPermission`, `AlreadyExists`, `BadRequest` and `RequestLimit` to its kind.
  - `userMessage(new Error("x"))` returns a generic message without the stack.
  - `config()` honors `BAZAAR_URL="https://x.test/"` → `"https://x.test"`.
- [ ] **Step 2:** Run `npm test` and expect failures.
- [ ] **Step 3: Implement.**
  - `package.json`: `"type":"module"`, scripts `test` (vitest run), `build` (node build.mjs), `typecheck` (tsc --noEmit).
  - `build.mjs`: bundles `src/main.ts` → `dist/server.js` with esbuild for `platform: node`, `format: esm`, `target: node20`, all dependencies bundled.
- [ ] **Step 4:** Run `npm test && npm run typecheck` and expect PASS.
- [ ] **Step 5:** Commit: `feat(mcp): scaffold package, config, error model`.

---

### Task 2: Credentials store

**Files:**
- Create: `src/credentials.ts`
- Test: `test/credentials.test.ts`

**Interfaces:**
- Produces:
  - `type Credentials = { baseUrl: string; dashboardToken: string; userId: string; userName: string; appTokens: Record<string, { token: string; dataUri: string; expiresAt?: number }> }`
  - `loadCredentials(): Promise<Credentials | null>`
  - `saveCredentials(c: Credentials): Promise<void>`
  - `clearCredentials(): Promise<void>`

- [ ] **Step 1:** Tests use a temp `XDG_CONFIG_HOME`:
  - `load` returns null when the file is absent.
  - `save` then `load` round-trips.
  - The file mode is `0o600` and the directory mode is `0o700` (skip on win32).
  - Credentials saved for `baseUrl` A are ignored (`load` returns null) when `BAZAAR_URL` is B.
- [ ] **Step 2:** Run and expect failures.
- [ ] **Step 3:** Implement. Write atomically: write a temp file with mode `0600`, then rename.
- [ ] **Step 4:** Run and expect PASS.
- [ ] **Step 5:** Commit: `feat(mcp): credentials file store`.

---

### Task 3: HTTP layer, dashboard client, PKCE, test fake

**Files:**
- Create: `src/bazaar-client/{http.ts,dashboard.ts,pkce.ts,types.ts}`, `test/mock-bazaar.ts`
- Test: `test/dashboard.test.ts`

**Interfaces** (confirmed live — see `docs/superpowers/spike-findings.md`):
- Wire facts: whoami is `GET /api/v1/users` (no orgs in it); orgs from `GET /api/v1/organizations`. `oauth2/authorize` takes a **JSON** body `{client_id, redirect_uri, response_type:"code", state, code_challenge, code_challenge_method:"S256"}` and returns HTTP 200 with either `{data:{authorizationCode,…}}` or `{error:{message}}`. `oauth2/token` is form-encoded and returns `{access_token, refresh_token, api_uri}`; `dataUri = api_uri ?? baseUrl`.
- Produces:
  - `type App = { id: string; name: string; url: string; redirectUris: string[]; ownerId: string; ownerType: "user" | "org" }`
  - `type Me = { id: string; name: string; email?: string; orgs: { id: string; name: string }[] }`
  - `class DashboardClient`:
    - `constructor(baseUrl: string, token: string)`
    - `me(): Promise<Me>`
    - `listApps(): Promise<App[]>`
    - `getApp(id: string): Promise<App>`
    - `createApp(i: { name: string; url: string; redirectUris: string[]; orgId?: string }): Promise<App>`
    - `updateApp(id: string, patch: Partial<Pick<App, "name" | "url" | "redirectUris">>): Promise<App>`
    - `deleteApp(id: string): Promise<void>`
    - `authorizeApp(appId: string, redirectUri: string): Promise<{ token: string; dataUri: string; expiresAt?: number }>`. Generates PKCE, calls `/api/v1/oauth2/authorize`, then `/api/v1/oauth2/token` (form-encoded).
  - `pkce(): Promise<{ verifier: string; challenge: string }>`
  - `test/mock-bazaar.ts`: `startMockBazaar(): Promise<{ url: string; devLogin(email: string): Promise<string>; close(): Promise<void> }>`. Spawns the `bzr` bin from devDependency `@bzr/bazaar-mock` with `-p <free port>`, waits until `GET /api/v1/apps` answers (401 is fine), and `devLogin` calls `POST /api/v1/auth/dev-login {email, handle, name}` → `{token}`. One mock per test file (`beforeAll`). Token revocation is simulated with a syntactically valid but wrong token (e.g. the real token with its last char changed). **Spike finding: the mock serves every route and event this plan uses — no hand-written fake.**
- Error mapping in `http.ts`:
  - 401 → `expired`
  - 403 profile-incomplete → `bad_request`, with the detail "finish your Bazaar profile at cloud.bzr.dev"
  - 404 → `not_found`
  - 429 → `rate_limited`
  - fetch failure → `network`

- [ ] **Step 1:** Write tests against `startMockBazaar()`:
  - `createApp` then `listApps` includes it.
  - `updateApp` replaces `redirectUris`.
  - `deleteApp` then `getApp` throws `not_found`.
  - `authorizeApp` returns `{token, dataUri}` and a `socket.io-client` connection to `dataUri` with that token connects.
  - `pkce()` unit test: `challenge === base64url(sha256(verifier))`, verifier 43–128 chars.
  - With a wrong token, every method throws kind `expired`.
  - **Review Focus 4:** for every thrown error in these tests, `String(err)`, `err.detail` and `userMessage(err)` do not contain the token.
- [ ] **Step 2:** Run and expect failures.
- [ ] **Step 3:** Implement `http.ts` (with redaction of the token from any message), `pkce.ts` (node:crypto, base64url) and `dashboard.ts`, using routes and fields from `spike-findings.md`.
- [ ] **Step 4:** Run and expect PASS.
- [ ] **Step 5:** Commit: `feat(mcp): dashboard client with app CRUD and OAuth app-token exchange`.

---

### Task 4: Auth provider

**Files:**
- Create: `src/auth/provider.ts`, `src/auth/pasted-token.ts`
- Test: `test/pasted-token.test.ts`

**Interfaces:**
- Consumes: `DashboardClient` (Task 3), the credentials functions (Task 2), and `startMockBazaar` (Task 3) for tests.
- Produces:
  - `interface AuthProvider { dashboard(): Promise<DashboardClient>; appSession(appId: string): Promise<{ token: string; dataUri: string }>; connect(): Promise<Me>; disconnect(): Promise<void> }`
  - `class PastedTokenProvider implements AuthProvider`:
    - `constructor(opts: { captureToken: () => Promise<string> })`. `captureToken` is the connect page from Task 5, injected so it can be faked in tests.
    - `connect()` captures a token, validates it with `me()`, then saves credentials and returns `Me`.
    - `appSession(appId)` returns the cached token or calls `authorizeApp`. For the redirect URI it uses the app's first registered URI (`getApp`), so the app is never modified.
    - When the dashboard token is missing, it throws `not_connected`.
    - When a cached app token is rejected, it re-authorizes once, then rethrows.

- [ ] **Step 1:** Tests, with a fake `captureToken` returning a mock dev-login token:
  - `connect` saves credentials and returns the name.
  - `connect` with an invalid token throws `expired` and saves nothing.
  - `appSession` caches: the second call makes no authorize request.
  - `appSession` on an app with zero redirect URIs throws `bad_request`, with a detail that names `apps_update`.
  - `dashboard()` before `connect` throws `not_connected`.
- [ ] **Step 2:** Run, then implement.
- [ ] **Step 3:** Run, expect PASS, then commit: `feat(mcp): pasted-token auth provider`.

---

### Task 5: Connect page

**Files:**
- Create: `src/auth/connect-page.ts`
- Test: `test/connect-page.test.ts`

**Interfaces:**
- Produces: `captureTokenViaLocalPage(opts?: { timeoutMs?: number; open?: (url: string) => void; baseUrl?: string }): Promise<string>`
  - It starts `node:http` on `127.0.0.1:0` and serves `GET /<random 32-hex>`: one HTML page with a password-type input and short copy instructions. Copy: *"1. Open <baseUrl> and log in. 2. Press F12 (Mac: ⌥⌘I), open Console, type `copy(localStorage.token)` and press Enter. 3. Paste here."* It also includes Safari and Firefox notes.
  - It accepts `POST /<same path>` with a form-encoded `token`.
  - It answers 404 for any other path or method.
  - It resolves on the first valid post, then closes the server.
  - It opens the URL with `open` (default: platform `open`, `xdg-open` or `start` via `child_process`, and also writes the URL to stderr without any token).
  - It rejects with `BazaarToolError("bad_request", "Connect page timed out…")` after `timeoutMs`, which defaults to 300000.

- [ ] **Step 1:** Tests, with `open` capturing the URL:
  - A POST to the URL resolves with the token, and the server is closed afterwards (a second request fails to connect).
  - A GET to `/wrong` returns 404, and a POST to `/wrong` doesn't resolve the promise.
  - With `timeoutMs: 50`, it rejects with a timeout and the port is freed.
  - Two sequential captures both work.
  - The served HTML contains `copy(localStorage.token)` and `type="password"`.
- [ ] **Step 2:** Run, then implement.
- [ ] **Step 3:** Run, expect PASS, then commit: `feat(mcp): local one-time token paste page`.

---

### Task 6: Data API client

**Files:**
- Create: `src/bazaar-client/data.ts`, extend `types.ts`
- Test: `test/data.test.ts`

**Interfaces** (event names from `server/routes/api.ts`; payload shapes confirmed live in `spike-findings.md`). Wire facts: enum values are lowercase strings (`"any"`, `"read"`); `links:create` returns no URL — build it as `dataUri + "/l/" + id`; error acks are `{error:{type,message}}` with AlreadyExists = 6.
- Produces:
  - `type Filter = Record<string, unknown>` (SDK filter syntax, passed through)
  - `type GranteeType = "user" | "team" | "org" | "group" | "any" | "admins"`
  - `type PermissionType = "read" | "insert" | "update" | "delete"`
  - Both map to the SDK's enum values as confirmed in the spike.
  - `class DataClient`:
    - `static connect(session: { token: string; dataUri: string }): Promise<DataClient>`
    - `close(): void`
    - `collectionsList(ownerId?: string): Promise<string[]>`
    - `getAll(c: string, o: { filter?: Filter; startOffset?: number; endOffset?: number; orderBy?: Record<string, "asc" | "desc">; ownerId?: string }): Promise<Doc[]>`
    - `getOne(c: string, id: string, ownerId?: string): Promise<Doc | null>`
    - `insertOne(c: string, doc: Doc, ownerId?: string): Promise<string>`
    - `updateOne(c: string, id: string, patch: Partial<Doc>, ownerId?: string): Promise<void>`
    - `deleteOne(c: string, id: string, ownerId?: string): Promise<void>`
    - `permissionsList(o?: { collectionName?: string }): Promise<Permission[]>`
    - `permissionsCreate(p: { collectionName: string; granteeType: GranteeType; granteeId?: string; types: PermissionType[]; filter?: Filter }, notify?: { message?: string }): Promise<Permission>`
    - `permissionsDelete(id: string): Promise<void>`
    - `linksList(): Promise<Link[]>`
    - `linksCreate(t: { collectionName: string; types: PermissionType[]; filter?: Filter }, description?: string, limit?: number): Promise<Link>`
    - `linksDelete(id: string): Promise<void>`
    - `grantedList(): Promise<GrantedPermission[]>`
    - `groupsList(): Promise<Group[]>`
    - `groupsCreate(name: string, members?: string[]): Promise<Group>`
    - `groupsAddMember(id: string, userId: string): Promise<void>`
    - `groupsRemoveMember(id: string, userId: string): Promise<void>`
  - `type Doc = { id: string; [k: string]: unknown }`
  - **Error handling:** a reply with `{error:{type,message}}` throws `BazaarToolError(fromBazaarErrorType(type), message)`. A socket `connect_error` on auth throws `expired`. Each emit times out after 15 s with `network`.
  - **Owner contexts:** when `ownerId` is given, it emits `v1:createContext` first, once per owner per connection.

- [ ] **Step 1:** Tests against `startMockBazaar()` (Task 3) with an app created via `DashboardClient` and a session from `authorizeApp`:
  - Insert, then `getAll` with filter `{ status: { $eq: "open" } }` returns only matches.
  - A duplicate `insertOne` throws `already_exists`.
  - `permissionsCreate`, then `permissionsList` includes it, and after `permissionsDelete` it's gone.
  - `linksCreate` returns a URL.
  - A wrong app token makes `connect` throw `expired`.
  - With `ownerId`, `v1:createContext` is emitted once across two calls (unit test with a stubbed socket).
- [ ] **Step 2:** Run, then implement.
- [ ] **Step 3:** Run, expect PASS, then commit: `feat(mcp): Socket.IO data API client`.

---

### Task 7: MCP server shell, account and app tools

**Files:**
- Create: `src/server.ts`, `src/tools/account.ts`, `src/tools/apps.ts`, `src/tools/format.ts`
- Test: `test/tools-apps.test.ts`

**Interfaces:**
- Consumes: `AuthProvider` (Task 4).
- Produces:
  - `buildServer(auth: AuthProvider): McpServer`. Registers all tool modules. Each module exports `register(server: McpServer, ctx: { auth: AuthProvider }): void`.
  - `withData<T>(ctx, appId: string, fn: (d: DataClient) => Promise<T>): Promise<T>`, in `format.ts`. It first checks that `appId` is in `listApps()` (otherwise `not_found` with the detail "not one of your apps"), opens the client, runs `fn` and closes the client.
  - Every tool handler catches errors and returns `{ isError: true, content: [{ type: "text", text: userMessage(e) }] }`.
- **Tools** (name: input → output text):
  - `bazaar_connect`: `{}` → "Connected as <name>". It calls `auth.connect()`, and the tool description tells Claude a browser page will open.
  - `bazaar_whoami`: `{}` → name, id and orgs.
  - `apps_list`: `{}` → JSON array of `{id,name,url,redirectUris,owner}`.
  - `apps_get`: `{appId}`.
  - `apps_create`: `{name, url, redirectUris?: string[], orgId?}` → the app. `redirectUris` defaults to `[url]`.
  - `apps_update`: `{appId, name?, url?, addRedirectUris?: string[], removeRedirectUris?: string[]}`. The output lists the final redirect URIs.
  - `apps_delete`: `{appId, confirm?: boolean}`.
- Annotations:
  - read-only: `whoami`, `apps_list`, `apps_get`
  - destructive: `apps_delete`

- [ ] **Step 1:** Tests use `InMemoryTransport` + the MCP `Client` against `buildServer(new PastedTokenProvider({captureToken: async () => token}))`, where `token` comes from `mock.devLogin(...)` and `BAZAAR_URL` points at the mock:
  - `listTools` contains exactly the 7 names above with the stated annotations.
  - `apps_create`, then `apps_list` includes it.
  - `apps_update` with `addRedirectUris` merges without duplicates.
  - `apps_delete` without `confirm` leaves the app in place, and the output starts "Would delete"; with `confirm: true` the app is gone.
  - Calling `apps_list` before `bazaar_connect` returns `isError` with text containing `bazaar_connect`.
- [ ] **Step 2:** Run, then implement.
- [ ] **Step 3:** Run, expect PASS, then commit: `feat(mcp): server shell with account and app tools`.

---

### Task 8: Data tools

**Files:**
- Create: `src/tools/data.ts`
- Test: `test/tools-data.test.ts`

**Interfaces:**
- Consumes: `withData` (Task 7) and `DataClient` (Task 6).
- **Tools** (all take `appId` and optional `ownerId`):
  - `collections_list` → names.
  - `collection_query`: `{collection, filter?, orderBy?, offset?: number = 0, limit?: number = 50 (max 500)}` → `{ docs, returned, truncated }`. `truncated` is true when more docs exist; fetch `limit+1` to tell.
  - `collection_get`: `{collection, id}`.
  - `collection_insert_many`: `{collection, docs: Doc[] (1–1000)}`. Inserts in order and doesn't stop on a failure. Returns `{ inserted: string[], failed: { index, id?, error }[] }` and a one-line summary, e.g. "Inserted 25 of 30; 5 failed (already exist): …".
  - `collection_update`: `{collection, id, patch}`, using `updateOne` semantics (nested objects merge, arrays replace). The description says so.
  - `collection_delete`: `{collection, ids?: string[], filter?, confirm?}`. Exactly one of `ids` or `filter`. Without `confirm`, it reports how many docs match and changes nothing.
  - `collection_export`: `{collection, filter?, format: "json"|"csv", path: string}`. Pages through all docs (500 at a time) and writes to `path`, creating the parent directory. It refuses a path inside `~/.config/bazaar-mcp`. Returns the count and the path, never the data. CSV columns are the union of top-level keys, with nested values JSON-encoded.
- Annotations:
  - read-only: `collections_list`, `collection_query`, `collection_get`, `collection_export` (it writes only local files)
  - destructive: `collection_delete`

- [ ] **Step 1:** Tests:
  - **Review Focus 2:** `insert_many` with 30 docs where doc 5 duplicates an existing id → `inserted.length === 29`, `failed[0].index === 4`, kind `already_exists`.
  - **Review Focus 3:** with 120 docs, `collection_query` with no limit → `returned === 50`, `truncated === true`; with `limit: 1000` → `returned === 120`, `truncated === false`.
  - `collection_delete` with a filter and no `confirm` → text "Would delete 3 documents", and the count is unchanged.
  - `collection_export` to CSV → the file has a header and 120 rows, and the tool output doesn't contain a doc value.
  - An `appId` not in `apps_list` → `isError`, "not one of your apps".
- [ ] **Step 2:** Run, then implement.
- [ ] **Step 3:** Run, expect PASS, then commit: `feat(mcp): collection data tools`.

---

### Task 9: Sharing and group tools

**Files:**
- Create: `src/tools/sharing.ts`, `src/tools/groups.ts`, extend `src/tools/format.ts`
- Test: `test/tools-sharing.test.ts`

**Interfaces:**
- Produces: `describeGrant(p: { collectionName: string; granteeType: GranteeType; granteeId?: string; granteeLabel?: string; types: PermissionType[]; filter?: Filter }): string`, in `format.ts`. Examples:
  - `"Anyone can read and insert into \`rsvps\`."`
  - `"Team core-wg can read and update \`experiments\` where status = open."`
- **Tools** (all take `appId`):
  - `permissions_list`: `{collection?}` → each permission with `describeGrant`.
  - `permissions_grant`: `{collection, granteeType, granteeId?, types, filter?, notifyMessage?}`.
  - `permissions_revoke`: `{permissionId, confirm?}`.
  - `links_list`.
  - `links_create`: `{collection, types, filter?, description?, limit?: number = 1}`. Returns the URL, plus `describeGrant` phrased as "Anyone who opens this link (up to N people) can …".
  - `links_delete`: `{linkId, confirm?}`.
  - `granted_list`: what others have shared with me in this app.
  - `groups_list`.
  - `groups_create`: `{name, members?}`.
  - `groups_add_member`: `{groupId, userId}`.
  - `groups_remove_member`: `{groupId, userId, confirm?}`.
- Every grant or link output starts with its `describeGrant` sentence.

- [ ] **Step 1:** Tests:
  - `describeGrant` covers ANY+read+insert, TEAM with a label and a filter, and USER without a label (falls back to the id). Assert the exact strings.
  - `permissions_grant` output starts with the summary sentence, and `permissions_list` shows it.
  - `permissions_revoke` without `confirm` doesn't change anything.
  - `links_create` returns a URL and says "up to 1 person".
- [ ] **Step 2:** Run, then implement.
- [ ] **Step 3:** Run, expect PASS, then commit: `feat(mcp): permissions, links and groups tools`.

---

### Task 10: stdio entry, bundle, plugin packaging

**Files:**
- Create: `src/main.ts`, `plugins/bazaar/.claude-plugin/plugin.json`, `plugins/bazaar/.mcp.json`, `.claude-plugin/marketplace.json`, `README.md`
- Test: `test/stdio.test.ts`

**Interfaces:**
- `main.ts`: `buildServer(new PastedTokenProvider({ captureToken: captureTokenViaLocalPage }))` connected to `StdioServerTransport`. It logs only to stderr and never logs tool arguments.
- `.mcp.json`: `{"mcpServers":{"bazaar":{"command":"node","args":["${CLAUDE_PLUGIN_ROOT}/mcp/dist/server.js"],"env":{}}}}`.
- `plugin.json`: name `bazaar`, version `0.1.0`, a description and an author. The author is set by the human; leave it as a placeholder and ask before committing.
- `marketplace.json`: one plugin entry with `source: "./plugins/bazaar"`.
- README: Aaron-level install for the desktop app (add marketplace → install `bazaar` → restart) and the CLI (`/plugin marketplace add <repo>` then `/plugin install bazaar`). It also states the cloud-session limitation in one paragraph.

- [ ] **Step 1:** Test: spawn `node dist/server.js` with the MCP `Client` + `StdioClientTransport`, then `listTools`. Expect all tools from Tasks 7–9 (25 names), and no stdout output except protocol frames.
- [ ] **Step 2:** Run `npm run build && npm test` and expect PASS.
- [ ] **Step 3:** Run `claude plugin validate plugins/bazaar` if available. Otherwise run `claude --plugin-dir plugins/bazaar` and check that `/mcp` lists `bazaar` as connected. Expected: valid, connected.
- [ ] **Step 4:** Commit, including `dist/server.js`: `feat: package bazaar plugin with bundled MCP server`.

---

### Task 11: Live end-to-end check (manual, with the human)

**Files:**
- Create: `docs/superpowers/live-check.md` (the checklist plus results)

- [ ] **Step 1:** In a Claude Code session with `--plugin-dir plugins/bazaar`, run each of these:
  - `bazaar_connect`, pasting the token into the local page
  - `apps_create` with name `bzrai-live-check`
  - `collection_insert_many` with 3 docs into `items`
  - `collection_query`
  - `permissions_grant` (ANY, read)
  - `links_create`
  - `collection_export` (csv)
  - `permissions_revoke` with confirm
  - `apps_delete` with confirm
- [ ] **Step 2:** Record in `live-check.md`:
  - each tool's result
  - the approval prompts Claude Code showed
  - confirmation that the transcript contains no token. Search the session JSONL for the first 12 characters of the token and expect no match.
- [ ] **Step 3:** Commit: `test: live end-to-end check against cloud.bzr.dev`.
