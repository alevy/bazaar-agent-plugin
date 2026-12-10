import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { DevMockProvider, RESET_MESSAGE } from "../src/dev/dev-provider.js";
import { buildServer } from "../src/server.js";
import { register as registerDev } from "../src/tools/dev.js";

const BRIEF = `# Dinners: brief

## Who uses it

| Who | What they do in the app | Needs a Bazaar login? |
|---|---|---|
| Aaron (owner) | runs it from Claude | yes |
| Host | claims a week | yes |
| Guest | RSVPs | yes |
`;

type Call = (name: string, args?: Record<string, unknown>) => Promise<{ isError: boolean; text: string }>;
const dirs: string[] = [];
const providers: DevMockProvider[] = [];
/** Every tool output, checked for tokens at the end. */
const outputs: string[] = [];
/** Every dashboard and app token the providers held. */
const tokens = new Set<string>();
type Peek = { people: { token: string }[]; sessions: Map<string, { token: string }> };
function collectTokens(): void {
  for (const p of providers) {
    const x = p as unknown as Peek;
    for (const person of x.people) tokens.add(person.token);
    for (const s of x.sessions.values()) tokens.add(s.token);
  }
}

async function project(devPort = 5191): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bazaar-devproj-"));
  dirs.push(dir);
  await writeFile(join(dir, "bazaar.json"), JSON.stringify({ appId: "", devPort, pagesUrl: "" }));
  await mkdir(join(dir, "docs"));
  await writeFile(join(dir, "docs", "brief.md"), BRIEF);
  await writeFile(join(dir, ".gitignore"), "node_modules\n");
  return dir;
}

async function connect(projectDir: string): Promise<{ dev: DevMockProvider; call: Call }> {
  const dev = new DevMockProvider({ projectDir });
  providers.push(dev);
  const server = buildServer(dev);
  registerDev(server, { auth: dev, dev });
  const client = new Client({ name: "test", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call: Call = async (name, args = {}) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    const text = r.content[0]!.text;
    outputs.push(text);
    return { isError: !!r.isError, text };
  };
  return { dev, call };
}

const idOf = async (call: Call) => /Id: (\S+)/.exec((await call("bazaar_whoami")).text)![1]!;

let dir: string;
let dev: DevMockProvider;
let call: Call;
let appId: string;

beforeAll(async () => {
  dir = await project();
  ({ dev, call } = await connect(dir));
});

afterAll(async () => {
  for (const p of providers) await p.stop();
  for (const d of dirs) await rm(d, { recursive: true, force: true });
});

describe("dev tools", () => {
  afterEach(async () => {
    collectTokens();
    await call("dev_as", { person: "you" }).catch(() => {});
  });

  it("dev_start creates you plus two people from the brief, writes the env file and gitignore", async () => {
    const r = await call("dev_start");
    expect(r.isError).toBe(false);
    const s = dev.state();
    appId = s.appId;
    expect(s.appId).toMatch(/^local-bazaar-devproj-/);
    expect(s.mockUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(s.people.map((p) => p.name)).toEqual(["you", "Dana (host)", "Sam (guest)"]);
    expect(s.people.map((p) => p.email)).toEqual(["you@example.com", "dana@example.com", "sam@example.com"]);
    expect(s.people[0]!.addresses).toEqual(["http://localhost:5191/", "http://127.0.0.1:5191/"]);
    expect(s.people[1]!.addresses).toEqual(["http://dana.localhost:5191/"]);
    for (const p of s.people) {
      expect(r.text).toContain(p.email);
      for (const addr of p.addresses) expect(r.text).toContain(addr);
    }
    const env = await readFile(join(dir, ".env.development.local"), "utf8");
    expect(env).toContain(`VITE_BAZAAR_URI=${s.mockUrl}\n`);
    expect(env).toContain(`VITE_BAZAAR_APP_ID=${s.appId}\n`);
    expect(env).toContain(`VITE_OWNER_ID=${s.people[0]!.id}\n`);
    const ignore = await readFile(join(dir, ".gitignore"), "utf8");
    expect(ignore).toBe("node_modules\n.bazaar-dev/\n.env.development.local\n");
    // Test ids never reach bazaar.json.
    expect(JSON.parse(await readFile(join(dir, "bazaar.json"), "utf8")).appId).toBe("");
  });

  it("a second dev_start changes nothing", async () => {
    const before = dev.state();
    const files = await Promise.all([".env.development.local", ".gitignore"].map((f) => stat(join(dir, f))));
    const r = await call("dev_start", { people: ["Zed"] });
    expect(r.isError).toBe(false);
    expect(r.text).toMatch(/already running/);
    expect(dev.state()).toEqual(before);
    const after = await Promise.all([".env.development.local", ".gitignore"].map((f) => stat(join(dir, f))));
    expect(after.map((s) => s.mtimeMs)).toEqual(files.map((s) => s.mtimeMs));
  });

  it("dev_as Dana writes into Dana's data; you read it after Dana grants access", async () => {
    const youId = await idOf(call);
    expect((await call("dev_as", { person: "Dana" })).text).toContain("Dana (host)");
    expect(dev.current()).toBe("Dana (host)");
    const danaId = await idOf(call);
    expect(danaId).not.toBe(youId);
    expect((await call("apps_list")).text).toContain(appId);
    const ins = await call("collection_insert_many", { appId, collection: "dinners", docs: [{ id: "d1", what: "soup" }] });
    expect(ins.isError).toBe(false);
    const grant = await call("permissions_grant", { appId, collection: "dinners", granteeType: "user", granteeId: youId, types: ["read"] });
    expect(grant.isError).toBe(false);

    await call("dev_as", { person: "you" });
    // Your own database doesn't have Dana's dinners.
    const own = await call("collection_query", { appId, collection: "dinners" });
    expect(own.text).not.toContain("soup");
    const shared = await call("collection_query", { appId, collection: "dinners", ownerId: danaId });
    expect(shared.isError).toBe(false);
    expect(shared.text).toContain("soup");
  });

  it("refuses apps other than the test app", async () => {
    const r = await call("collection_query", { appId: "someone-elses", collection: "dinners" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/not found/i);
    await expect(dev.appSession("someone-elses")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("dev_as refuses an unknown person", async () => {
    const r = await call("dev_as", { person: "Nobody" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("Dana (host)");
  });

  it("dev_people_add adds Priya without a restart and keeps the data", async () => {
    const before = dev.state();
    const r = await call("dev_people_add", { names: ["Priya", "Dana"] });
    expect(r.isError).toBe(false);
    const s = dev.state();
    expect(s.mockUrl).toBe(before.mockUrl);
    expect(s.people.map((p) => p.name)).toEqual(["you", "Dana (host)", "Sam (guest)", "Priya"]);
    expect(r.text).toContain("priya@example.com");
    expect(r.text).toContain("http://priya.localhost:5191/");

    await call("dev_as", { person: "Dana" });
    expect((await call("collection_query", { appId, collection: "dinners" })).text).toContain("soup");
    // Priya can authorize (her address is a registered redirect URI) and work in her own data.
    await call("dev_as", { person: "priya" });
    const ins = await call("collection_insert_many", { appId, collection: "notes", docs: [{ id: "n1" }] });
    expect(ins.isError).toBe(false);
  });

  it("killing the mock makes the next data call say the test copy was reset", async () => {
    const pid = (dev as unknown as { mock: { pid: number } }).mock.pid;
    const gone = new Promise<void>((r) => (dev as unknown as { mock: { onExit(cb: () => void): void } }).mock.onExit(() => r()));
    process.kill(pid, "SIGKILL");
    await gone;
    const r = await call("collection_query", { appId, collection: "dinners" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain(RESET_MESSAGE);
    await expect(dev.dashboard()).rejects.toMatchObject({ kind: "bad_request", detail: RESET_MESSAGE });
    expect((await call("dev_as", { person: "Dana" })).text).toContain(RESET_MESSAGE);

    // dev_start again: a fresh copy, and it says so.
    const again = await call("dev_start");
    expect(again.isError).toBe(false);
    expect(again.text).toMatch(/fresh test copy/);
    expect(again.text).toMatch(/log in again/);
    expect((await call("collection_query", { appId, collection: "dinners" })).text).not.toContain("soup");
  });

  it("dev_stop stops it; later calls say so", async () => {
    expect((await call("dev_stop")).text).toMatch(/gone/);
    expect((await call("collections_list", { appId })).text).toContain(RESET_MESSAGE);
    expect((await call("dev_stop")).text).toMatch(/isn't running/);
  });

  it("before dev_start, tools say to run it", async () => {
    const other = await connect(await project());
    const r = await other.call("collection_query", { appId: "x", collection: "y" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/Run dev_start first/);
  });

  it("a second project gets its own mock port and its own addresses", async () => {
    const one = await connect(await project(5201));
    const two = await connect(await project(5202));
    expect((await one.call("dev_start", { people: ["Lee"] })).isError).toBe(false);
    expect((await two.call("dev_start", { people: ["Lee"] })).isError).toBe(false);
    const [a, b] = [one.dev.state(), two.dev.state()];
    expect(a.mockUrl).not.toBe(b.mockUrl);
    expect(a.people[1]!.addresses).toEqual(["http://lee.localhost:5201/"]);
    expect(b.people[1]!.addresses).toEqual(["http://lee.localhost:5202/"]);
    await one.dev.stop();
    await two.dev.stop();
  });

  it("refuses to start when BAZAAR_URL isn't loopback", async () => {
    const other = await connect(await project());
    process.env.BAZAAR_URL = "https://cloud.bzr.dev";
    try {
      const r = await other.call("dev_start");
      expect(r.isError).toBe(true);
      expect(r.text).toMatch(/only runs on this computer/);
      expect(other.dev.running).toBe(false);
    } finally {
      delete process.env.BAZAAR_URL;
    }
  });

  it("no tool output contains a token", async () => {
    expect(tokens.size).toBeGreaterThan(5);
    expect(outputs.length).toBeGreaterThan(10);
    for (const out of outputs) {
      expect(out).not.toMatch(/eyJ[\w-]+\.[\w-]+/);
      expect(out).not.toMatch(/Bearer/i);
      for (const t of tokens) expect(out).not.toContain(t);
    }
  });
});
