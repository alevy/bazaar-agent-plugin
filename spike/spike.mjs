// Throwaway spike: exercises Bazaar's REST + OAuth2(PKCE) + Socket.IO data API from Node.
// Never prints tokens. Token comes from spike/.token, or (mock only) SPIKE_DEV_LOGIN_EMAIL.
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { io } from "socket.io-client";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.BAZAAR_URL ?? "https://cloud.bzr.dev").replace(/\/+$/, "");
const REDIRECT = "http://localhost:5173";
const secrets = new Set();

// ---- redaction / shape helpers ------------------------------------------
const SECRET_KEY = /^(token|access_?token|refresh_?token|code|authorizationCode|id_?token|secret)$/i;
function scrubString(s) {
  let out = String(s);
  for (const v of secrets) if (v) out = out.split(v).join("[REDACTED]");
  out = out.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[REDACTED-JWT]");
  out = out.replace(/([?&](?:code|token|access_token)=)[^&#\s"]+/gi, "$1[REDACTED]");
  return out;
}
function shape(v, depth = 0) {
  if (v === null) return null;
  if (Array.isArray(v)) return v.length === 0 ? [] : [`(${v.length} items)`, depth < 4 ? shape(v[0], depth + 1) : "..."];
  if (typeof v === "object") {
    if (depth >= 4) return "{...}";
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = SECRET_KEY.test(k) ? "[REDACTED]" : shape(x, depth + 1);
    return o;
  }
  if (typeof v === "string") return v.length > 60 ? scrubString(v.slice(0, 60)) + "..." : scrubString(v);
  return v;
}
const show = (v) => scrubString(JSON.stringify(shape(v)));
const log = (step, ok, msg) => console.log(`[${ok ? "OK  " : "FAIL"}] ${step}: ${scrubString(msg)}`);

async function step(name, fn) {
  try {
    const r = await fn();
    log(name, true, r === undefined ? "" : show(r));
    return { ok: true, value: r };
  } catch (e) {
    log(name, false, e?.shapeInfo ?? String(e?.message ?? e));
    return { ok: false, error: e };
  }
}

async function http(method, path, { body, form, auth, headers = {} } = {}) {
  const h = { ...headers };
  if (auth) h.authorization = `Bearer ${auth}`;
  let payload;
  if (form) { h["content-type"] = "application/x-www-form-urlencoded"; payload = new URLSearchParams(form).toString(); }
  else if (body !== undefined) { h["content-type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers: h, body: payload, redirect: "manual" });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = undefined; }
  const info = { status: res.status, body: json !== undefined ? json : text.slice(0, 200) };
  if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.shapeInfo = `HTTP ${res.status} ${show(info.body)}`; e.info = info; throw e; }
  // An app-level {error:{message}} in a 200 is also a failure for the oauth routes
  return info;
}

// ---- token ---------------------------------------------------------------
let TOKEN;
if (process.env.SPIKE_DEV_LOGIN_EMAIL) {
  // Mock / dev servers only: POST /api/v1/auth/dev-login
  const email = process.env.SPIKE_DEV_LOGIN_EMAIL;
  const r = await http("POST", "/api/v1/auth/dev-login", { body: { email, handle: "spikeuser", name: "Spike User" } }).catch((e) => { console.log("dev-login failed:", e.shapeInfo); process.exit(1); });
  TOKEN = r.body.token;
} else {
  try { TOKEN = readFileSync(join(here, ".token"), "utf8").trim(); }
  catch { console.error("Missing spike/.token (dashboard JWT)."); process.exit(1); }
}
secrets.add(TOKEN);
console.log(`Base URL: ${BASE}`);

// ---- steps ---------------------------------------------------------------
let appId, userId;

await step("a. GET /api/v1/apps", async () => (await http("GET", "/api/v1/apps", { auth: TOKEN })).body);

await step("b. GET /api/v1/users (whoami)", async () => {
  const r = (await http("GET", "/api/v1/users", { auth: TOKEN })).body;
  userId = r.id;
  return r;
});

try {
  const created = await step("c. POST /api/v1/apps", async () => {
    const r = (await http("POST", "/api/v1/apps", { auth: TOKEN, body: { name: "bzrai-spike", url: REDIRECT, redirectUris: [REDIRECT] } })).body;
    appId = r.id;
    return r;
  });

  if (appId) {
    // d. PKCE authorize
    const verifier = randomBytes(48).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const state = randomBytes(16).toString("base64url");
    let code;
    await step("d. POST /api/v1/oauth2/authorize (JSON body)", async () => {
      const r = (await http("POST", "/api/v1/oauth2/authorize", {
        auth: TOKEN,
        body: { client_id: appId, redirect_uri: REDIRECT, response_type: "code", state, code_challenge: challenge, code_challenge_method: "S256", scope: "openid profile email" },
      })).body;
      // errors come back as 200 {error:{message}}
      if (r.error) { const e = new Error("authorize error"); e.shapeInfo = "200 " + show(r); throw e; }
      const loc = new URL(r.redirectURL);
      code = loc.searchParams.get("code");
      secrets.add(code);
      return { ...r, _redirectState: loc.searchParams.get("state") === state ? "state matches" : "state MISMATCH", _origin: loc.origin };
    });

    // e. token exchange
    let accessToken, apiUri = BASE;
    if (code) {
      await step("e. POST /api/v1/oauth2/token (form)", async () => {
        const r = (await http("POST", "/api/v1/oauth2/token", {
          form: { grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: appId, code_verifier: verifier },
        })).body;
        accessToken = r.access_token;
        if (accessToken) secrets.add(accessToken);
        if (r.refresh_token) secrets.add(r.refresh_token);
        if (typeof r.api_uri === "string" && r.api_uri) apiUri = r.api_uri;
        return { ...r, _socketUri: apiUri, _socketUriSource: r.api_uri ? "api_uri" : "BAZAAR_URL fallback" };
      });
    }

    // f. socket.io data API
    if (accessToken) {
      let socket;
      try {
        socket = await new Promise((resolve, reject) => {
          const s = io(apiUri, { auth: { token: accessToken }, reconnection: false });
          const t = setTimeout(() => { s.close(); reject(new Error("connect timeout")); }, 15000);
          s.on("connect", () => { clearTimeout(t); resolve(s); });
          s.on("connect_error", (e) => { clearTimeout(t); s.close(); reject(new Error(`connect_error: ${e.message} data=${show(e.data)}`)); });
        });
        log("f0. socket connect", true, `id present=${!!socket.id}`);
      } catch (e) { log("f0. socket connect", false, String(e.message)); }

      if (socket) {
        const emit = (event, payload) => new Promise((resolve, reject) => {
          socket.timeout(30000).emit(event, payload, (timeout, resp) => {
            if (timeout) return reject(Object.assign(new Error("no answer"), { shapeInfo: "timeout / no ack" }));
            if (resp?.error) return reject(Object.assign(new Error("api error"), { shapeInfo: "error=" + show(resp.error) }));
            resolve(resp);
          });
        });
        const col = `spike_${Date.now().toString(36)}`;
        let permId, linkId;
        const doc = { id: "spike-doc-1", hello: "world", n: 1 };
        await step("f1. v1:collections:create", () => emit("v1:collections:create", { collectionName: col }));
        await step("f2. v1:collection:insertOne", () => emit("v1:collection:insertOne", { collectionName: col, doc }));
        await step("f3. v1:collection:insertOne (same id, expect AlreadyExists)", () => emit("v1:collection:insertOne", { collectionName: col, doc }));
        await step("f4. v1:collection:getAll", () => emit("v1:collection:getAll", { collectionName: col }));
        await step("f5. v1:collections:list", () => emit("v1:collections:list", {}));
        await step("f6. v1:permissions:create (any/read)", async () => { const r = await emit("v1:permissions:create", { permission: { collectionName: col, granteeType: "any", types: ["read"] } }); permId = r.id; return r; });
        await step("f7. v1:permissions:list", () => emit("v1:permissions:list", { query: { collectionName: col } }));
        await step("f8. v1:links:create", async () => { const r = await emit("v1:links:create", { permission: { collectionName: col, types: ["read"] }, description: "spike", limit: 1 }); linkId = r.data?.id; return r; });
        await step("f9. v1:links:list", () => emit("v1:links:list", { query: { collectionName: col } }));
        if (permId) await step("f10. v1:permissions:delete", () => emit("v1:permissions:delete", { permissionId: permId }));
        if (linkId) await step("f11. v1:links:delete (cleanup)", () => emit("v1:links:delete", { linkId }));
        await step("f12. v1:collections:drop (cleanup)", () => emit("v1:collections:drop", { collectionName: col }));
        socket.close();
      }
    }
  }
} finally {
  if (appId) {
    await step("g. DELETE /api/v1/apps/:id", async () => (await http("DELETE", `/api/v1/apps/${appId}`, { auth: TOKEN })).body);
  }
}
process.exit(0);
