import { afterAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MockProcess, mockEntry } from "../src/dev/mock-process.js";

// The mock validates emails with Joi's TLD list, so use example.com here.
const OWNER = "owner@example.com";

const started: MockProcess[] = [];
const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), "mock-process-"));
  dirs.push(d);
  return d;
}

async function start(extra: { preferredPort?: number } = {}): Promise<MockProcess> {
  const m = await MockProcess.start({
    appId: "local-demo",
    appUrl: "http://localhost:5173/",
    redirectUris: ["http://localhost:5173/", "http://127.0.0.1:5173/"],
    ownerEmail: OWNER,
    cwd: await tempDir(),
    ...extra,
  });
  started.push(m);
  return m;
}

async function devLogin(url: string, email: string): Promise<string> {
  const handle = email.split("@")[0].replace(/[^a-z0-9]/gi, "").toLowerCase() + "user";
  const res = await fetch(`${url}/api/v1/auth/dev-login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, handle, name: handle }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

function canListen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = createServer();
    s.once("error", () => resolve(false));
    s.listen(port, () => s.close(() => resolve(true)));
  });
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

afterAll(async () => {
  await Promise.all(started.map((m) => m.stop()));
  await Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true })));
});

describe("mockEntry", () => {
  it("resolves a runnable command", () => {
    const e = mockEntry();
    expect(e.command).toBe(process.execPath);
    expect(e.args[0]).toMatch(/mock\.js$/);
  });
});

describe("MockProcess", () => {
  it("starts on a loopback url, answers dev-login, and logs to mock.log", async () => {
    const m = await start();
    expect(m.url).toBe(`http://127.0.0.1:${m.port}`);
    const token = await devLogin(m.url, OWNER);
    expect(token.length).toBeGreaterThan(20);
    const log = await readFile(join(m.cwd, "mock.log"), "utf8");
    expect(typeof log).toBe("string");
  });

  it("uses the preferred port when free, and another port when it is taken", async () => {
    const a = await start();
    const b = await start({ preferredPort: a.port });
    expect(b.port).not.toBe(a.port);
    await devLogin(b.url, "second@example.com");

    await b.stop();
    const c = await start({ preferredPort: b.port });
    expect(c.port).toBe(b.port);
  });

  it("updateRedirectUris changes the app's redirect URIs", async () => {
    const m = await start();
    const token = await devLogin(m.url, OWNER);
    const uris = ["http://localhost:5174/", "http://alice.localhost:5174/"];
    await m.updateRedirectUris(uris, token);
    const res = await fetch(`${m.url}/api/v1/apps/local-demo`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const app = (await res.json()) as { redirectUris: string[]; url: string };
    expect(app.redirectUris).toEqual(uris);
    expect(app.url).toBe("http://localhost:5173/");
  });

  it("stop frees the port, ends the child, and fires onExit", async () => {
    const m = await start();
    const pid = m.pid;
    const exits: (number | null)[] = [];
    m.onExit((code) => exits.push(code));
    await m.stop();
    expect(alive(pid)).toBe(false);
    expect(await canListen(m.port)).toBe(true);
    expect(exits).toHaveLength(1);
    await m.stop(); // idempotent
  });
});
