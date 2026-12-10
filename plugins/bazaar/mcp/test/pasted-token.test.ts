import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PastedTokenProvider } from "../src/auth/pasted-token.js";
import { DashboardClient } from "../src/bazaar-client/dashboard.js";
import { loadCredentials } from "../src/credentials.js";
import { startMockBazaar, type MockBazaar } from "./mock-bazaar.js";

let mock: MockBazaar;
let good: string;
let dir: string;

beforeAll(async () => {
  mock = await startMockBazaar();
  good = await mock.devLogin("auth@example.com");
});
afterAll(async () => {
  await mock?.close();
});
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "bazaar-auth-"));
  process.env.XDG_CONFIG_HOME = dir;
  process.env.BAZAAR_URL = mock.url;
});
afterEach(async () => {
  vi.restoreAllMocks();
  delete process.env.XDG_CONFIG_HOME;
  delete process.env.BAZAAR_URL;
  await rm(dir, { recursive: true, force: true });
});

const provider = (token = good) => new PastedTokenProvider({ captureToken: async () => token });

function corrupt(jwt: string): string {
  const parts = jwt.split(".");
  const sig = parts[2]!;
  const i = Math.floor(sig.length / 2);
  parts[2] = sig.slice(0, i) + (sig[i] === "A" ? "B" : "A") + sig.slice(i + 1);
  return parts.join(".");
}

async function newApp(redirectUris: string[]) {
  return new DashboardClient(mock.url, good).createApp({ name: "a", url: "http://localhost:5173", redirectUris });
}

describe("PastedTokenProvider", () => {
  it("connect saves credentials and returns the user", async () => {
    const me = await provider().connect();
    expect(me.name).toBeTruthy();
    const c = await loadCredentials();
    expect(c?.dashboardToken).toBe(good);
    expect(c?.userName).toBe(me.name);
    expect(c?.appTokens).toEqual({});
  });

  it("connect with an invalid token throws expired and saves nothing", async () => {
    await expect(provider(corrupt(good)).connect()).rejects.toMatchObject({ kind: "expired" });
    expect(await loadCredentials()).toBeNull();
  });

  it("dashboard() before connect throws not_connected", async () => {
    await expect(provider().dashboard()).rejects.toMatchObject({ kind: "not_connected" });
  });

  it("appSession before connect throws not_connected", async () => {
    await expect(provider().appSession("x")).rejects.toMatchObject({ kind: "not_connected" });
  });

  it("appSession caches: second call makes no authorize request", async () => {
    const p = provider();
    await p.connect();
    const app = await newApp(["http://localhost:5173/cb"]);
    const spy = vi.spyOn(DashboardClient.prototype, "authorizeApp");
    const a = await p.appSession(app.id);
    const b = await p.appSession(app.id);
    expect(a).toEqual(b);
    expect(a.token).toBeTruthy();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![1]).toBe("http://localhost:5173/cb");
  });

  it("appSession on an app with no redirect URIs throws bad_request naming apps_update", async () => {
    const p = provider();
    await p.connect();
    const app = await newApp([]);
    const err = await p.appSession(app.id).catch((e) => e);
    expect(err).toMatchObject({ kind: "bad_request" });
    expect(err.detail).toContain("apps_update");
  });

  it("invalidateAppSession makes the next appSession re-authorize", async () => {
    const p = provider();
    await p.connect();
    const app = await newApp(["http://localhost:5173/cb"]);
    const spy = vi.spyOn(DashboardClient.prototype, "authorizeApp");
    await p.appSession(app.id);
    await p.invalidateAppSession(app.id);
    expect((await loadCredentials())?.appTokens[app.id]).toBeUndefined();
    await p.appSession(app.id);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("re-authorizes when the cached token is past its expiry", async () => {
    const p = provider();
    await p.connect();
    const app = await newApp(["http://localhost:5173/cb"]);
    await p.appSession(app.id);
    const c = (await loadCredentials())!;
    const { saveCredentials } = await import("../src/credentials.js");
    c.appTokens[app.id]!.expiresAt = Date.now() - 1000;
    await saveCredentials(c);
    const spy = vi.spyOn(DashboardClient.prototype, "authorizeApp");
    await p.appSession(app.id);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("disconnect clears credentials", async () => {
    const p = provider();
    await p.connect();
    await p.disconnect();
    expect(await loadCredentials()).toBeNull();
  });
});
