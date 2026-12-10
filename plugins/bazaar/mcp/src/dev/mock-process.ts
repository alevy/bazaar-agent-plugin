import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type MockStartOptions = {
  appId: string;
  appUrl: string;
  redirectUris: string[];
  ownerEmail: string;
  preferredPort?: number;
  /** Working dir for the mock: its blob store (.db/) and mock.log live here. */
  cwd: string;
};

const READY_TIMEOUT_MS = 30_000;
const STOP_GRACE_MS = 3_000;
const START_ATTEMPTS = 3;

/**
 * How to run the mock: the bundled dist/mock.js (shipped with the plugin) if present,
 * else the `bzr` bin from the @bzr/bazaar-mock dependency.
 */
export function mockEntry(): { command: string; args: string[] } {
  const here = dirname(fileURLToPath(import.meta.url));
  // Bundled: dist/server.js sits next to dist/mock.js. From source: src/dev → ../../dist.
  for (const p of [join(here, "mock.js"), join(here, "..", "..", "dist", "mock.js")]) {
    if (existsSync(p)) return { command: process.execPath, args: [p] };
  }
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("@bzr/bazaar-mock/package.json");
  const pkg = require(pkgPath) as { bin: string | Record<string, string> };
  const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin.bzr;
  return { command: process.execPath, args: [join(dirname(pkgPath), rel)] };
}

/** True if nothing listens on the port (checked on all interfaces, as the mock binds, and on loopback). */
async function portFree(port: number): Promise<boolean> {
  const tryListen = (host?: string) =>
    new Promise<boolean>((resolve) => {
      const s = createServer();
      s.once("error", () => resolve(false));
      const done = () => s.close(() => resolve(true));
      if (host) s.listen(port, host, done);
      else s.listen(port, done);
    });
  return (await tryListen()) && (await tryListen("127.0.0.1"));
}

function anyFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });
}

async function pickPort(preferred?: number): Promise<number> {
  if (preferred !== undefined && (await portFree(preferred))) return preferred;
  for (let i = 0; i < 5; i++) {
    const p = await anyFreePort();
    if (await portFree(p)) return p;
  }
  return anyFreePort();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class MockProcess {
  readonly url: string;
  private exitCode: number | null | undefined = undefined;
  private readonly exitCbs: ((code: number | null) => void)[] = [];
  private readonly killOnParentExit = () => {
    if (this.exitCode === undefined) this.child.kill("SIGKILL");
  };

  private constructor(
    private readonly child: ChildProcess,
    readonly port: number,
    readonly cwd: string,
    private readonly appId: string,
  ) {
    this.url = `http://127.0.0.1:${port}`;
    process.on("exit", this.killOnParentExit);
    // A spawn failure emits "error" and possibly no "exit": treat it as an exit so startup fails fast.
    child.once("error", () => {
      if (this.exitCode === undefined) child.emit("exit", null, null);
    });
    child.once("exit", (code) => {
      this.exitCode = code;
      process.off("exit", this.killOnParentExit);
      for (const cb of this.exitCbs) cb(code);
    });
  }

  get pid(): number {
    return this.child.pid ?? -1;
  }

  static async start(o: MockStartOptions): Promise<MockProcess> {
    mkdirSync(o.cwd, { recursive: true });
    let lastError: unknown;
    let preferred = o.preferredPort;
    // A port can be taken between the check and the child's listen; retry on a new port.
    for (let attempt = 0; attempt < START_ATTEMPTS; attempt++) {
      const port = await pickPort(preferred);
      preferred = undefined;
      try {
        return await MockProcess.startOn(o, port);
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError;
  }

  private static async startOn(o: MockStartOptions, port: number): Promise<MockProcess> {
    const { command, args } = mockEntry();
    const argv = [...args, "-i", o.appId, "-u", o.appUrl, "-o", o.ownerEmail, "-p", String(port)];
    for (const r of o.redirectUris) argv.push("-r", r);
    const logFd = openSync(join(o.cwd, "mock.log"), "a");
    let child: ChildProcess;
    try {
      child = spawn(command, argv, {
        cwd: o.cwd,
        stdio: ["ignore", logFd, logFd],
        // JSON logs (pretty logging needs a transport the bundle lacks); keep the log small.
        env: { ...process.env, NODE_ENV: "production", LOG_FORMAT: "json", LOG_LEVEL: "warn" },
      });
    } finally {
      closeSync(logFd);
    }
    const m = new MockProcess(child, port, o.cwd, o.appId);
    const deadline = Date.now() + READY_TIMEOUT_MS;
    for (;;) {
      if (m.exitCode !== undefined) {
        throw new Error(`the local Bazaar mock exited during startup (code ${m.exitCode}); see ${join(o.cwd, "mock.log")}`);
      }
      try {
        await fetch(`${m.url}/api/v1/apps`);
        return m;
      } catch {
        if (Date.now() > deadline) {
          await m.stop();
          throw new Error(`the local Bazaar mock did not start in time; see ${join(o.cwd, "mock.log")}`);
        }
        await sleep(150);
      }
    }
  }

  /** Replace the mock app's redirect URIs. The mock's PUT replaces name/url too, so send them back unchanged. */
  async updateRedirectUris(uris: string[], ownerToken: string): Promise<void> {
    const path = `${this.url}/api/v1/apps/${encodeURIComponent(this.appId)}`;
    const headers = { authorization: `Bearer ${ownerToken}`, accept: "application/json" };
    const cur = await fetch(path, { headers });
    if (!cur.ok) throw new Error(`could not read the test app (HTTP ${cur.status})`);
    const app = (await cur.json()) as { name: string; url: string; feePercent?: number };
    const res = await fetch(path, {
      method: "PUT",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ name: app.name, url: app.url, redirectUris: uris, feePercent: app.feePercent }),
    });
    if (!res.ok) throw new Error(`could not update the test app's addresses (HTTP ${res.status})`);
  }

  onExit(cb: (code: number | null) => void): void {
    this.exitCbs.push(cb);
  }

  async stop(): Promise<void> {
    if (this.exitCode !== undefined) return;
    const exited = new Promise<void>((r) => this.child.once("exit", () => r()));
    this.child.kill("SIGTERM");
    await Promise.race([exited, sleep(STOP_GRACE_MS)]);
    if (this.exitCode === undefined) {
      this.child.kill("SIGKILL");
      await exited;
    }
  }
}
