# Bringing the Claude plugin into Bazaar

This brief is for a Claude session working in the Bazaar monorepo (`bzr-sys/bazaar`), with this repo checked out next to it. It covers two jobs:

1. **Move the plugin into the monorepo**, so it ships from Bazaar.
2. **Add the server pieces** that replace the plugin's stopgap login with a real one, then host its MCP server inside Bazaar.

Work in that order, and in the stage order below. Each stage leaves everything working. Stop at the end of each stage for review.

**Bazaar's own rules win.** Read the monorepo's `CLAUDE.md`, `CONTEXT.md`, `API_INVARIANTS.md` and `ARCHITECTURE.md` before changing anything, and follow them where this brief is silent or disagrees. In particular, this is a **core** feature: any Bazaar deployment can use it, so it uses no cloud words and no cloud-only hooks.

## What's in this repo

| Path | What it is |
|---|---|
| `plugins/bazaar/` | The Claude Code plugin: `.claude-plugin/plugin.json`, `.mcp.json`, `hooks/`, `skills/`, `mcp/`, `evals/` |
| `plugins/bazaar/skills/` | Eight skills: `bazaar` (router), `bazaar-scope`, `bazaar-design`, `bazaar-build` (with the app starter `template/`), `bazaar-deploy`, `bazaar-console`, `bazaar-debug`, `bazaar-connect` |
| `plugins/bazaar/mcp/` | The MCP server (TypeScript, `@modelcontextprotocol/sdk`, stdio). `dist/` is committed: the plugin runs `node dist/server.js` with no install |
| `plugins/bazaar/mcp/src/auth/provider.ts` | **The seam.** `AuthProvider` is everything the tools need from a login: a `DashboardClient`, an app session per app, connect/disconnect. Today's implementation is `PastedTokenProvider` |
| `plugins/bazaar/mcp/src/bazaar-client/` | How the tools reach Bazaar: `dashboard.ts` (REST), `data.ts` (Socket.IO `v1:*` events) |
| `plugins/bazaar/mcp/src/tools/` | The tools: account, apps, data, sharing, groups, and `dev` (the local test copy) |
| `plugins/bazaar/mcp/src/dev/` | The local test copy: runs `@bzr/bazaar-mock` with pretend people. Stays local in every stage |
| `plugins/bazaar/evals/` | Scenario evals: Claude runs a task against the mock and stubbed GitHub/surge, and a judge grades it. Needs the `claude` CLI; not for CI |
| `.claude-plugin/marketplace.json` | Lets people install the plugin with `/plugin marketplace add <repo>` |
| `docs/superpowers/specs/` | Design history and the reasons behind decisions. `spike-findings.md` next to it has wire facts checked against cloud.bzr.dev |

## How the plugin talks to Bazaar today

The user pastes their **dashboard JWT** into a local page the MCP server opens. With it the MCP server calls exactly these:

| Call | Used for |
|---|---|
| `GET /api/v1/users` | who is connected |
| `GET /api/v1/organizations` | orgs the user can create apps under |
| `GET, POST /api/v1/apps`, `GET, PUT, DELETE /api/v1/apps/:id` | app management |
| `POST /api/v1/oauth2/authorize` (JSON) then `POST /api/v1/oauth2/token` (form) | a data token for one app, as the user |
| Socket.IO with that app token: `v1:collections:*`, `v1:collection:*`, `v1:createContext`, `v1:permissions:*`, `v1:links:*`, `v1:granted_permissions:list`, `v1:groups:*` | data, sharing and groups |

Nothing else. The problem is the dashboard JWT: it lasts 30 days, `authenticate` checks only who it belongs to, and copying it out of `localStorage` is beyond the people this plugin is for.

## What doesn't change

Keep these out of scope. If a step seems to need one of them, stop and ask.

- The data API, Socket.IO events, `appData`, permissions, filters and app databases.
- The SDK and how apps log in.
- The dashboard login itself (WorkOS, dashboard JWTs), except that dashboard routes also accept the new token where listed.
- Existing OAuth2 behaviour for apps: same endpoints, same responses, same exact-match redirect rule.

## Part 1: move the plugin into the monorepo

1. Copy `plugins/bazaar/` to a new top-level folder, `claude-plugin/`. Copy `.claude-plugin/marketplace.json` to the monorepo root, with the plugin `source` set to `./claude-plugin` and `owner` set to Bazaar's details.
2. Add `claude-plugin/mcp` to `pnpm-workspace.yaml` as a private package (e.g. `@bzr/claude-mcp`). Replace its `package-lock.json` with the workspace lockfile. Its dependencies must pass the workspace's supply-chain settings (`minimumReleaseAge`, `trustPolicy`, `blockExoticSubdeps`).
3. Use the workspace `mock` package instead of the npm `@bzr/bazaar-mock` in `mcp/build.mjs`, so the bundled test copy always matches the server.
4. **Don't** add `claude-plugin/skills/bazaar-build/template/` to the workspace. It's what end users copy and install with npm, so it keeps its own `package-lock.json`. Do keep its `@bzr/bazaar` version in step with the SDK on release.
5. `mcp/dist/` stays committed (installed plugins run it directly). Add a check, in CI or a test, that a fresh build matches the committed `dist/`.
6. Wire `pnpm test` for `claude-plugin/mcp` (vitest, 169 tests at handover) into the repo's test command. Leave the evals out of CI: they need the `claude` CLI and cost tokens.
7. Fix paths in `README.md`, `evals/README.md` and the eval scripts. `docs/superpowers/` can stay in this repo; link to it from `claude-plugin/README.md` instead of copying it.
8. **License:** the plugin has none yet. Ask before choosing.

Done when: `pnpm install` and `pnpm test` pass at the root, `claude --plugin-dir claude-plugin` loads eight skills and both MCP servers, and `claude plugin validate claude-plugin` passes.

## Part 2: a real login

### Stage A: a developer token and browser login (the local plugin stops pasting tokens)

**A1. A developer token.** A token a user grants to a tool. It can do exactly what the table above lists, and nothing on the account itself (email, profile, payments, purchases, deleting the account, other sessions).
- Issue it through the existing OAuth2 server (`server/oauth2/`, `@node-oauth/oauth2-server`), with authorization code + PKCE and refresh tokens, under a new scope (e.g. `developer`).
- Its consent is saved and revocable like `app_authorizations`. "Log out everywhere" (`tokenVersion`) must end it too.
- Add a "Connected tools" list to the dashboard account page: which tools hold a developer token, when it was last used, and a Revoke button.
- Add audit categories for granting, using and revoking it.

**A2. Accept it on exactly those routes.** Extend `authenticate` (`server/middleware/auth.ts`) with an option that also accepts a developer token, and use it only on the routes in the table. All other dashboard routes keep refusing it.
- On `POST /api/v1/oauth2/authorize` with a developer token, authorize only apps the user owns or administers. Today the dashboard JWT can authorize any app as the user. A tool must not.
- Alternative, if cleaner: a dedicated exchange (developer token → app token for an owned app) instead of reusing `/oauth2/authorize`. The plugin side is a one-function change either way (`DashboardClient.authorizeApp`).

**A3. Browser login for a built-in client.**
- Add a standard `GET /api/v1/oauth2/authorize` that sends the browser through the dashboard login, shows a consent screen ("Claude wants to manage your Bazaar apps and their data", naming what it can't do), then redirects back with a code. The dashboard already has the pieces (login popups, `authReturnTo`, app consent). Reuse them.
- Register one built-in public client, "Bazaar for Claude", with no secret. For **this client only**, accept redirect URIs `http://127.0.0.1:<any port>/<path>` (RFC 8252 loopback). Other apps keep exact matching.

**A4. Plugin side** (in `claude-plugin/mcp`):
- Write `BrowserLoginProvider implements AuthProvider`. It listens on `127.0.0.1:0`, opens the authorize URL with PKCE, takes the code at its callback, exchanges it, and stores and refreshes the token in the existing credentials file (`src/credentials.ts`).
- Use the existing two-phase connect, so `bazaar_connect` returns the URL at once and `waitForConnect` resolves on the callback.
- Delete `PastedTokenProvider`, `auth/connect-page.ts` and the paste page.
- Update the `bazaar-connect` skill: no token page, no "copy from the browser", and keep the rule that tokens never go through the chat.

Done when: a fresh user runs `claude --plugin-dir claude-plugin`, asks to build an app, clicks the link Claude gives, logs in, approves, and the plugin creates and deploys an app. No token is ever copied, and revoking the tool in the dashboard stops it.

### Stage B: Bazaar hosts the MCP server (any Claude, including claude.ai)

Follow the MCP authorization spec, current version, at https://modelcontextprotocol.io/specification. Read it first: MCP clients expect these exact documents and behaviours.

**B1. Discovery.**
- `/mcp` answers a request without a token with `401` and `WWW-Authenticate: Bearer resource_metadata="<url>"`.
- Serve `/.well-known/oauth-protected-resource` (RFC 9728), naming Bazaar as the authorization server.
- Serve `/.well-known/oauth-authorization-server` (RFC 8414): authorize and token endpoints, `code_challenge_methods_supported: ["S256"]`, the grant types, and the registration options from B2.
- These are root routes; core mounts them itself.

**B2. Client registration.** MCP clients aren't registered Bazaar apps.
- Support Client ID Metadata Documents and/or Dynamic Client Registration (RFC 7591), whichever the current spec and Claude's clients prefer.
- These clients are a new kind: no owner, no app database, no listing, only able to request the `developer` scope.
- Allow their redirect URIs: loopback, as in A3, and the https URIs they declare.
- Rate-limit registration.
- On the consent screen, show the redirect URI's domain beside the client's name, since a client can claim any name.

**B3. Standard token endpoint behaviour for these clients.**
- Return RFC 6749 error bodies (`{"error": "invalid_grant", ...}`). Today's `{error: {message}}` stays for existing apps, since the SDK reads it.
- Accept the `resource` parameter (RFC 8707) and bind the token to `/mcp`.

**B4. The `/mcp` endpoint.**
- Mount the plugin's tools in the server with the SDK's `StreamableHTTPServerTransport`, stateless: one `McpServer` per request.
- Each request gets a `BearerTokenProvider implements AuthProvider` built from the request's developer token. Its `startConnect` and `disconnect` say that connecting happens in the client.
- Reuse `buildServer(auth)` from `claude-plugin/mcp/src/server.ts` unchanged. To start, let the tools reach the API over HTTP and Socket.IO exactly as they do today (loopback to `publicUrl()`). That keeps the endpoint a thin, separate layer. Calling the stores in-process is a later optimization, not a requirement.
- Leave out the `dev` tools (the test copy runs on the user's computer).
- Add rate limits, and audit entries per tool call (tool name and app id; never arguments or data).

**B5. Plugin side.**
- In `claude-plugin/.mcp.json`, point `bazaar` at the hosted endpoint: `{"type": "http", "url": "<Bazaar URL>/mcp"}`. Keep `bazaar-dev` as the local stdio server.
- Remove `BrowserLoginProvider`, or keep it only for self-hosted setups without `/mcp`.
- Update `bazaar-connect` for the client's own Connect flow, and note in the README that claude.ai users can add Bazaar as a custom connector.

Done when:
- `claude mcp add --transport http bazaar <url>/mcp` and claude.ai's "add custom connector" both connect through login and consent, and list and create apps.
- The plugin's `bazaar-deploy` evals pass with the hosted server against a local Bazaar.
- The MCP Inspector shows the discovery documents as valid.

## Checks at every stage

- The MCP server's own tests (`pnpm test` in `claude-plugin/mcp`) and Bazaar's server tests pass.
- New server routes get tests in Bazaar's style (`server/tests/`), including refusals: a developer token on any route not in the table, `authorize` for an app the user doesn't own, a revoked token, a token bound to another resource.
- Update `API_INVARIANTS.md` (through `server/tests/*-spec/rules.ts` and `pnpm spec:doc` where it's generated) for every new route and rule.
- Never log tokens, authorization codes or tool arguments.

## Open questions for Sascha

- Developer token and refresh token lifetimes.
- Client ID Metadata Documents, Dynamic Client Registration, or both.
- Whether `/oauth2/authorize` takes the developer token (A2), or a dedicated exchange endpoint does.
- Where the plugin lives in the monorepo (`claude-plugin/` is a suggestion), and its license.

Related asks (separate work, not part of this brief):
- **Per-app storage names in the SDK.** `bazaar_token` and friends become `bazaar_<appId>_token`, so two apps on one origin stop overwriting each other's login.
- **Test users inside Bazaar.** The hosted MCP could then test multi-person apps the way the local test copy does.
