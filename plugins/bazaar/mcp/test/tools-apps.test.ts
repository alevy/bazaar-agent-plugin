import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthProvider } from "../src/auth/provider.js";
import { PastedTokenProvider } from "../src/auth/pasted-token.js";
import { DashboardClient } from "../src/bazaar-client/dashboard.js";
import { BazaarToolError } from "../src/errors.js";
import { buildServer } from "../src/server.js";
import { withData } from "../src/tools/format.js";
import { startMockBazaar, type MockBazaar } from "./mock-bazaar.js";

const connectMock = vi.hoisted(() => vi.fn());
vi.mock("../src/bazaar-client/data.js", () => ({ DataClient: { connect: connectMock } }));

let mock: MockBazaar;
let token: string;
let dir: string;

beforeAll(async () => {
  mock = await startMockBazaar();
  token = await mock.devLogin("tools@example.com");
});
afterAll(async () => {
  await mock?.close();
});
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "bazaar-tools-"));
  process.env.XDG_CONFIG_HOME = dir;
  process.env.BAZAAR_URL = mock.url;
});
afterEach(async () => {
  delete process.env.XDG_CONFIG_HOME;
  delete process.env.BAZAAR_URL;
  await rm(dir, { recursive: true, force: true });
});

async function setup() {
  const server = buildServer(new PastedTokenProvider({ captureToken: async () => token }));
  const client = new Client({ name: "test", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    return { isError: !!r.isError, text: r.content[0]!.text };
  };
  return { client, call };
}

describe("tools", () => {
  it("lists exactly the 25 tools with annotations", async () => {
    const { client } = await setup();
    const tools = (await client.listTools()).tools;
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        "apps_create", "apps_delete", "apps_get", "apps_list", "apps_update", "bazaar_connect", "bazaar_whoami",
        "collection_delete", "collection_export", "collection_get", "collection_insert_many", "collection_query",
        "collection_update", "collections_list",
        "granted_list", "groups_add_member", "groups_create", "groups_list", "groups_remove_member", "links_create", "links_delete",
        "links_list", "permissions_grant", "permissions_list", "permissions_revoke",
      ].sort(),
    );
    const by = Object.fromEntries(tools.map((t) => [t.name, t.annotations]));
    for (const n of ["bazaar_whoami", "apps_list", "apps_get"]) expect(by[n]?.readOnlyHint).toBe(true);
    expect(by.apps_delete?.destructiveHint).toBe(true);
    for (const n of ["collections_list", "collection_query", "collection_get"]) expect(by[n]?.readOnlyHint).toBe(true);
    expect(by.collection_export?.readOnlyHint).toBe(false);
    expect(by.collection_export?.destructiveHint).toBe(true);
    expect(by.apps_update?.destructiveHint).toBe(true);
    expect(by.collection_delete?.destructiveHint).toBe(true);
    for (const n of ["permissions_list", "links_list", "granted_list", "groups_list"]) expect(by[n]?.readOnlyHint).toBe(true);
    for (const n of ["permissions_revoke", "links_delete", "groups_remove_member"]) expect(by[n]?.destructiveHint).toBe(true);
    for (const n of ["collection_insert_many", "collection_update"]) expect(by[n]?.readOnlyHint).toBe(false);
    expect(tools.find((t) => t.name === "bazaar_connect")!.description).toMatch(/never ask the user to paste a token/i);
  });

  it("errors with bazaar_connect hint before connecting", async () => {
    const { call } = await setup();
    const r = await call("apps_list");
    expect(r.isError).toBe(true);
    expect(r.text).toContain("bazaar_connect");
  });

  it("connects, whoami, create, list, update, delete", async () => {
    const { call } = await setup();
    const c = await call("bazaar_connect");
    expect(c.text).toMatch(/^Connected as /);
    expect(c.text).not.toContain(token);
    expect((await call("bazaar_whoami")).text).toContain("Id:");

    const created = await call("apps_create", { name: "T7", url: "http://localhost:5100/" });
    expect(created.isError).toBe(false);
    expect(created.text).toContain("Redirect URIs: http://localhost:5100/");
    const id = JSON.parse((await call("apps_list")).text).find((a: any) => a.name === "T7").id as string;
    expect(JSON.parse((await call("apps_get", { appId: id })).text).id).toBe(id);

    const u = await call("apps_update", {
      appId: id,
      addRedirectUris: ["http://localhost:5100/", "http://localhost:5100/cb"],
    });
    expect(u.text).toContain("Redirect URIs are now: http://localhost:5100/, http://localhost:5100/cb");
    const u2 = await call("apps_update", { appId: id, removeRedirectUris: ["http://localhost:5100/cb"], name: "T7b" });
    expect(u2.text).toContain("Redirect URIs are now: http://localhost:5100/\n");

    const dry = await call("apps_delete", { appId: id });
    expect(dry.text.startsWith("Would delete")).toBe(true);
    expect(JSON.parse((await call("apps_list")).text).some((a: any) => a.id === id)).toBe(true);
    await call("apps_delete", { appId: id, confirm: true });
    expect(JSON.parse((await call("apps_list")).text).some((a: any) => a.id === id)).toBe(false);
  });
});

describe("app ownership", () => {
  it("apps_get, apps_update and apps_delete refuse an app the user doesn't manage", async () => {
    const stranger = await mock.devLogin("stranger@example.com");
    const other = await new DashboardClient(mock.url, stranger).createApp({ name: "NotYours", url: "http://localhost:5999/", redirectUris: [] });
    const { call } = await setup();
    await call("bazaar_connect");
    for (const [name, args] of [
      ["apps_get", { appId: other.id }],
      ["apps_update", { appId: other.id, name: "Mine now" }],
      ["apps_delete", { appId: other.id }],
      ["apps_delete", { appId: other.id, confirm: true }],
    ] as const) {
      const r = await call(name, args);
      expect(r.isError, name).toBe(true);
      expect(r.text, name).toContain("not one of your apps");
      expect(r.text, name).not.toContain("NotYours");
    }
    expect((await new DashboardClient(mock.url, stranger).getApp(other.id)).name).toBe("NotYours");
  });

  it("apps_update with no fields changes nothing", async () => {
    const { call } = await setup();
    await call("bazaar_connect");
    await call("apps_create", { name: "Noop", url: "http://localhost:5101/" });
    const id = JSON.parse((await call("apps_list")).text).find((a: any) => a.name === "Noop").id as string;
    const spy = vi.spyOn(DashboardClient.prototype, "updateApp");
    const r = await call("apps_update", { appId: id });
    expect(r.isError).toBe(false);
    expect(r.text).toMatch(/^Nothing to change/);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("withData", () => {
  const stub = (apps: string[]) => {
    const invalidate = vi.fn(async () => {});
    const auth = {
      dashboard: async () => ({ listApps: async () => apps.map((id) => ({ id })) }),
      appSession: vi.fn(async () => ({ token: "t", dataUri: "u" })),
      invalidateAppSession: invalidate,
    } as unknown as AuthProvider;
    return { auth, invalidate };
  };
  const expired = () => new BazaarToolError("expired");
  beforeEach(() => connectMock.mockReset());

  it("rejects apps that are not the user's", async () => {
    const { auth } = stub(["a"]);
    await expect(withData({ auth }, "b", async () => 1)).rejects.toMatchObject({ kind: "not_found", detail: "not one of your apps" });
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("closes the client and returns the result", async () => {
    const close = vi.fn();
    connectMock.mockResolvedValue({ close });
    const { auth } = stub(["a"]);
    expect(await withData({ auth }, "a", async () => 42)).toBe(42);
    expect(close).toHaveBeenCalledOnce();
  });

  it("retries once after expired, invalidating the session", async () => {
    const close = vi.fn();
    connectMock.mockRejectedValueOnce(expired()).mockResolvedValue({ close });
    const { auth, invalidate } = stub(["a"]);
    expect(await withData({ auth }, "a", async () => "ok")).toBe("ok");
    expect(invalidate).toHaveBeenCalledWith("a");
    expect(connectMock).toHaveBeenCalledTimes(2);
  });

  it("retries when fn throws expired, closing each client", async () => {
    const close = vi.fn();
    connectMock.mockResolvedValue({ close });
    const { auth } = stub(["a"]);
    let n = 0;
    await withData({ auth }, "a", async () => {
      if (n++ === 0) throw expired();
    });
    expect(close).toHaveBeenCalledTimes(2);
  });

  it("propagates a second expired and does not retry other errors", async () => {
    connectMock.mockResolvedValue({ close: vi.fn() });
    const { auth, invalidate } = stub(["a"]);
    await expect(withData({ auth }, "a", async () => { throw expired(); })).rejects.toMatchObject({ kind: "expired" });
    expect(invalidate).toHaveBeenCalledOnce();
    invalidate.mockClear();
    await expect(withData({ auth }, "a", async () => { throw new BazaarToolError("no_permission"); })).rejects.toMatchObject({ kind: "no_permission" });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
