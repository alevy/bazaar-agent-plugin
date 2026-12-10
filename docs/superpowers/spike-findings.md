# Bazaar spike findings

Sections marked "from source" come from the Bazaar clone (server/, sdk/, frontend/, mock/). Mock results were observed by running `spike/spike.mjs` against `@bzr/bazaar-mock@1.6.0`. Nothing has been run against cloud.bzr.dev yet.

Run: `cd spike && npm install && node spike.mjs` (reads `spike/.token`, a dashboard JWT; base URL from `BAZAAR_URL`, default https://cloud.bzr.dev).

Conventions (from source):
- REST errors for most routes: HTTP 4xx/5xx with `{message}`. The oauth2 routes instead answer HTTP 200 `{error:{message}}` on authorize failures and HTTP 500 `{error:{message}}` on token failures.
- Socket acks: success is a plain object (`{id}`, `{data}`, `{message}`); failure is `{error:{type:number,message}}`. ErrorTypes include AlreadyExists=6, OrgDoesNotExist=12, TeamDoesNotExist=13, FileDoesNotExist=14, NoSpace=21, RequestLimit=22, LimitReached=23, plus Unspecified, BadRequest, NoPermission, ReservedCollectionName, CollectionDoesNotExist, DatabaseDoesNotExist (numeric values in server/errors/api.ts).

## a. List apps
- Route: `GET /api/v1/apps`, `Authorization: Bearer <dashboard JWT>`.
- Request: no body.
- Response (from source, confirmed shape on mock): array of apps `{id, ownerId, ownerType?, name, url, redirectUris[], feePercent?}`; apps the user owns plus apps of orgs they admin.
- Error: 401 for a bad or expired JWT.
- Live result: pending

## b. Who am I
- Route: `GET /api/v1/users` (`router.get("/")`, `getMyself`; allows an incomplete profile).
- Response: `{id, handle, name, email, createdAt, dbStorageUsedBytes, blobStorageUsedBytes, dbStorageLimitBytes|null, blobStorageLimitBytes|null, appDbStorageUsedBytes, appDbStorageLimitBytes|null, appBlobStorageUsedBytes, appBlobStorageLimitBytes|null}` plus deployment extras.
- Error: 401; 404 `{message:"User not found"}`.
- Live result: pending

## c. Create app
- Route: `POST /api/v1/apps`, JSON body.
- Joi: `name` string required; `url` http(s) URI required; `redirectUris` array of http(s) URIs; `feePercent` int >= 0; `orgId` string (org admins only).
- Response: `201 {id, ownerId, ownerType:"user"|"org", name, url, redirectUris, feePercent}`. App id is a UUIDv7.
- Error: 400 `{message}` (validation, not org admin, fee too high); 404 `{message:"Org does not exist"}`.
- Live result: pending

## d. OAuth2 authorize (PKCE S256)
- Route: `POST /api/v1/oauth2/authorize`, dashboard JWT as Bearer.
- Body: the dashboard frontend (OAuth2LoginView.vue) posts the login-page query object as JSON (`http.post("/oauth2/authorize", route.query)`): `client_id`, `redirect_uri`, `response_type=code`, `state`, `code_challenge`, `code_challenge_method=S256`, and `scope` (the SDK sends `openid profile email`). The server also mounts `express.urlencoded` globally, so form encoding probably works, but JSON is what the dashboard uses and what the spike sends.
- Response (HTTP 200): `{data:{authorizationCode, expiresAt, redirectUri, scope[], codeChallenge, codeChallengeMethod, client, user}, redirectURL:"<redirect_uri>?code=...&state=..."}`. The spike reads the code from `redirectURL`.
- Error: HTTP 200 `{error:{message}}`, e.g. "Invalid client: `redirect_uri` does not match client value. Got X, valid is Y". Profile-incomplete users are gated.
- Live result: pending

## e. OAuth2 token
- Route: `POST /api/v1/oauth2/token`, `application/x-www-form-urlencoded`, no auth header; public client (no client_secret for authorization_code or refresh_token).
- Body: `grant_type=authorization_code`, `code`, `redirect_uri` (must equal the authorize one), `client_id`, `code_verifier`.
- Response: `{access_token, refresh_token, api_uri?}`. `api_uri` appears only when the server's `publicUrl()` is configured. No `expires_in`, no `token_type` in source.
- Data-API URI: the SDK reads `response.api_uri` and stores it under localStorage `bazaar_api_uri`; otherwise it uses its configured `bazaarUri` (default https://cloud.bzr.dev, http://localhost:3377 in dev). Socket.IO connects to that origin at the default `/socket.io` path.
- Error: HTTP 500 `{error:{message}}`; HTTP 403 `{error: profileIncompleteBody}` for incomplete profiles.
- Live result: pending

## f. Socket.IO data API
Connect: `io(apiUri, {auth:{token: <app access_token>}})`. Note it is the app access token from step e, not the dashboard JWT. Auth failures arrive as `connect_error` (messages include "Unauthorized", "TokenExpiredError", "No token provided", "User does not exist"). Calls: `socket.timeout(ms).emit(event, payload, (timeoutErr, resp) => ...)`. `ownerId` is optional on every payload (defaults to the caller).

| Event | Payload | Success ack | Notes |
|---|---|---|---|
| `v1:collections:create` | `{collectionName}` | `{message:"Created collection: X"}` | exists: error type 6 "Collection already exists" |
| `v1:collection:insertOne` | `{collectionName, doc:{...}}` (doc may carry `id`) | `{id}` | duplicate id: `{error:{type:6,message:"Error inserting doc: Doc with this ID already exists"}}` (observed on mock) |
| `v1:collection:getAll` | `{collectionName, orderBy?, startOffset?, endOffset?, filter?}` | `{data:[docs]}` | |
| `v1:collections:list` | `{}` | `{data:[names]}` | reserved names hidden |
| `v1:permissions:create` | `{permission:{collectionName xor tableName, granteeType, granteeId?, types:[..], filter?}, notification?}` | `{id}` | granteeType: user/any/group/org/team/admins; types: read/insert/update/delete; user/org/team need granteeId |
| `v1:permissions:list` | `{query?:{collectionName, tableName, granteeType, granteeId, type}}` | `{data:[perm]}` | |
| `v1:permissions:delete` | `{permissionId}` | `{message:"Permission deleted"}` | |
| `v1:links:create` | `{permission:{collectionName, types, filter?}, description (max 30), limit (default 1)}` | `{data:{id, ownerId, appId, permission, description, limit, users:[]}}` | |
| `v1:links:list` | `{query?:{collectionName, type}}` | `{data:[link]}` | |
| `v1:links:delete` | `{linkId}` | `{message}` | |
| `v1:collections:drop` | `{collectionName}` | `{message}` | also removes that collection's permissions |

- Live result: pending

## g. Delete app
- Route: `DELETE /api/v1/apps/:appId`. Soft delete (`deletedAt` set, ownership moved to "bazaar"). Response `200 {id}`.
- Error: 404 `{message:"App does not exist"}`; 400 `{message:"You do not own this app"}`.
- Live result: pending

## Mock parity
`npx -y @bzr/bazaar-mock -p 3377` starts in roughly 20 s (first run downloads it). The dashboard login there is `POST /api/v1/auth/dev-login` (`{email, handle?, name?}` -> `{token, user, apiUrl}`), advertised by `GET /api/v1/auth/config -> {method:"dev"}`; any email works, no secret. The spike supports it with `SPIKE_DEV_LOGIN_EMAIL=owner@example.com` (the mock's default owner).

Observed against the mock: every step worked (a, b, c, d, e, f0 to f12, g). Shapes matched the source reading, including AlreadyExists (type 6) on the duplicate insert. Notes: the mock token response had no `api_uri`, so the socket URI fell back to the base URL; the mock's pre-seeded app "test" shows in the app list; the spike's f3 line prints FAIL by design (it captures the expected error). The mock's authorize `data.scope` came back as 3 items.

## Open questions
1. How does a user obtain a dashboard JWT on cloud.bzr.dev? Production uses WorkOS AuthKit and dev-login is off without a secret. Its lifetime, and revocation via `tokenVersion` (logout-everywhere), are unconfirmed.
2. Does production `/api/v1/oauth2/token` include `api_uri`? If not, is the data API on the same origin as cloud.bzr.dev?
3. App access and refresh token lifetimes (no `expires_in` in the response). Refresh uses `grant_type=refresh_token` in the same form encoding (not exercised).
4. Is a form-encoded authorize body accepted? Source suggests yes; untested.
5. Whether any scope value is required or enforced beyond `openid profile email`.
6. Profile-incomplete accounts get 403 on token exchange and a refused socket connect; the live account needs a handle and name.
7. Rate limits (`RequestLimit`, type 22) or app-count limits on cloud.bzr.dev; app delete is soft, so repeated spike runs may leave tombstones.
8. Whether `permissions:create` with granteeType `any` is restricted by `_permissions` filter rules on a fresh app (not seen on the mock).

## Live results (cloud.bzr.dev, 2026-12-09) — ALL STEPS PASSED

- a. `GET /api/v1/apps` → array of `{id, ownerId, name, url, redirectUris}`.
- b. **whoami = `GET /api/v1/users`** → `{id, handle, name, email, region, storage fields…}`. **No orgs**; list orgs via `GET /api/v1/organizations` (getMyOrgs).
- c. `POST /api/v1/apps` (JSON) → `{id, ownerId, ownerType:"user", name, url, redirectUris, feePercent}`.
- d. `POST /api/v1/oauth2/authorize` with **JSON body** works with the app's existing registered redirect URI (`http://localhost:5173`); PKCE S256 accepted. Response `{data:{authorizationCode, expiresAt, redirectUri, scope, codeChallenge…}, redirectURL}`. No app modification needed.
- e. `POST /api/v1/oauth2/token` (form) → `{access_token, refresh_token, api_uri:"https://api.bzr.dev"}`. **Data socket URI comes from `api_uri`** (≠ base URL in prod). A refresh_token is also issued.
- f. Socket.IO at `api_uri` with `{auth:{token}}`: all events worked. Error ack shape `{error:{type:number,message}}`; duplicate insert → `type 6` (AlreadyExists). Responses: insertOne `{id}`, getAll/list `{data:[…]}`, permissions:create `{id}`, permissions list items `{id, granteeType:"any", types:["read"], filter:{}, collectionName}` — **enum values are lowercase strings**. links:create `{data:{id, ownerId, appId, permission:{collectionName,types,filter}, description, limit, users}}` — **no URL returned**; the SDK builds it as `(api_uri || bazaarUri) + "/l/" + id` (sdk/src/api/permissions.ts:29, constants linkPath="/l/").
- g. `DELETE /api/v1/apps/:id` → `{id}`.

## Mock for tests
`npx -y @bzr/bazaar-mock -p 3377` serves all routes above; dashboard token via `POST /api/v1/auth/dev-login {email, handle, name}` → `{token}`. **Use the mock in integration tests instead of writing test/fake-bazaar.ts**, except for things the mock can't do (e.g. revoking a token → use an invalid token).
