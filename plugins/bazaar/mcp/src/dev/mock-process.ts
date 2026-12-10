import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, createWriteStream, existsSync, mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BazaarToolError } from "../errors.js";

export type MockStartOptions = {
  appId: string;
  appUrl: string;
  redirectUris: string[];
  ownerEmail: string;
  preferredPort?: number;
  /** Working dir for the mock: its blob store (.db/) and mock.log live here. */
  cwd: string;
  /** Test seam: runs after a port is picked and before the mock is spawned on it. */
  onPortPicked?: (port: number) => Promise<void>;
};

const READY_TIMEOUT_MS = 30_000;
const STOP_GRACE_MS = 3_000;
const START_ATTEMPTS = 3;
const MIN_NODE_MAJOR = 24;
/** Printed by the mock once its server is listening. */
const READY_LINE = "Running mock Bazaar server at";

/**
 * How to run the mock: node, our launcher (which ties the mock's life to ours and binds it to
 * loopback), then the bundled dist/mock.js (shipped with the plugin) if present, else the `bzr`
 * bin from the @bzr/bazaar-mock dependency.
 */
export function mockEntry(): { command: string; args: string[] } {
  const here = dirname(fileURLToPath(import.meta.url));
  // Bundled, dist/server.js sits next to dist/mock-launcher.mjs; from source, src/dev holds it.
  const launcher = join(here, "mock-launcher.mjs");
  if (!existsSync(launcher)) throw new BazaarToolError("local", `the mock launcher is missing (${launcher})`);
  // From source, the bundled mock is ../../dist/mock.js.
  for (const p of [join(here, "mock.js"), join(here, "..", "..", "dist", "mock.js")]) {
    if (existsSync(p)) return { command: process.execPath, args: [launcher, p] };
  }
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("@bzr/bazaar-mock/package.json");
  const pkg = require(pkgPath) as { bin: string | Record<string, string> };
  const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin.bzr;
  return { command: process.execPath, args: [launcher, join(dirname(pkgPath), rel)] };
}

/** True if nothing listens on the port, on all interfaces or on loopback. */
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

// ---- Cleanup of live mocks when this process goes away ----

const live = new Set<ChildProcess>();
let hooksInstalled = false;

function killAll(): void {
  for (const c of live) c.kill("SIGKILL");
}

/**
 * Kill live mocks when this process exits. "exit" covers normal exits; the signal handlers
 * cover SIGINT/SIGTERM/SIGHUP (how MCP hosts stop stdio servers). Adding a signal listener
 * removes Node's default "exit on signal", so we exit only when no one else listens for it.
 * SIGKILL can't be caught: the launcher's stdin pipe covers that case.
 */
function installHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;
  process.on("exit", killAll);
  const codes: Record<string, number> = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 };
  for (const [sig, n] of Object.entries(codes)) {
    const onSignal = () => {
      killAll();
      if (process.listenerCount(sig) === 1) process.exit(128 + n);
    };
    process.on(sig, onSignal);
  }
}

function checkNode(): void {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < MIN_NODE_MAJOR) {
    throw new BazaarToolError(
      "local",
      `Local testing needs Node.js ${MIN_NODE_MAJOR} or newer; you have ${process.versions.node}.`,
    );
  }
}

export class MockProcess {
  readonly url: string;
  private exitCode: number | null | undefined = undefined;
  private readonly exitCbs: ((code: number | null) => void)[] = [];
  private readonly child: ChildProcess;
  readonly port: number;
  readonly cwd: string;
  private readonly appId: string;

  private constructor(child: ChildProcess, port: number, cwd: string, appId: string) {
    this.child = child;
    this.port = port;
    this.cwd = cwd;
    this.appId = appId;
    this.url = `http://127.0.0.1:${port}`;
    live.add(child);
    // A spawn failure emits "error" and no "exit": treat it as an exit so startup fails fast.
    child.once("error", () => {
      if (child.pid === undefined && this.exitCode === undefined) child.emit("exit", null, null);
    });
    child.once("exit", (code) => {
      this.exitCode = code;
      live.delete(child);
      for (const cb of this.exitCbs) cb(code);
    });
  }

  get pid(): number {
    return this.child.pid ?? -1;
  }

  static async start(o: MockStartOptions): Promise<MockProcess> {
    checkNode();
    installHooks();
    mkdirSync(o.cwd, { recursive: true });
    // Test data lasts one session: start from an empty blob store and a fresh log.
    rmSync(join(o.cwd, ".db"), { recursive: true, force: true });
    writeFileSync(join(o.cwd, "mock.log"), "");
    let lastError: unknown;
    let preferred = o.preferredPort;
    // A port can be taken between the check and the mock's listen; the mock then exits, and we
    // retry on a new port.
    for (let attempt = 0; attempt < START_ATTEMPTS; attempt++) {
      const port = await pickPort(preferred);
      preferred = undefined;
      await o.onPortPicked?.(port);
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
    const logPath = join(o.cwd, "mock.log");
    const errFd = openSync(logPath, "a");
    let child: ChildProcess;
    try {
      child = spawn(command, argv, {
        cwd: o.cwd,
        // stdin: a pipe we never write to; the launcher exits when it closes (we died).
        // stdout: watched for the "listening" line, and copied to mock.log.
        stdio: ["pipe", "pipe", errFd],
        // JSON logs (pretty logging needs a transport the bundle lacks); keep the log small.
        env: { ...process.env, NODE_ENV: "production", LOG_FORMAT: "json", LOG_LEVEL: "warn" },
      });
    } finally {
      closeSync(errFd);
    }
    const m = new MockProcess(child, port, o.cwd, o.appId);
    const log = createWriteStream(logPath, { flags: "a" });
    let out = "";
    let listening = false;
    child.stdout!.on("data", (chunk: Buffer) => {
      log.write(chunk);
      if (!listening) {
        out += chunk.toString("utf8");
        listening = out.includes(READY_LINE);
      }
    });
    child.stdout!.once("close", () => log.end());

    const fail = async (why: string) => {
      await m.stop();
      return new Error(`the local Bazaar mock ${why}; see ${logPath}`);
    };
    const deadline = Date.now() + READY_TIMEOUT_MS;
    // Only the mock prints this after its own listen succeeds, so a foreign server on the port
    // can't pass: the mock would fail to bind (EADDRINUSE) and exit instead.
    while (!listening) {
      if (m.exitCode !== undefined) throw await fail(`exited during startup (code ${m.exitCode})`);
      if (Date.now() > deadline) throw await fail("did not start in time");
      await sleep(50);
    }
    // Confirm it answers HTTP on the url we hand out, with the mock's own 401 for anonymous calls.
    for (;;) {
      if (m.exitCode !== undefined) throw await fail(`exited during startup (code ${m.exitCode})`);
      try {
        const res = await fetch(`${m.url}/api/v1/apps`, { signal: AbortSignal.timeout(1000) });
        if (res.status === 401) return m;
        throw await fail(`answered unexpectedly (HTTP ${res.status})`);
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("the local Bazaar mock")) throw e;
        if (Date.now() > deadline) throw await fail("did not answer in time");
        await sleep(100);
      }
    }
  }

  /**
   * Replace the mock app's redirect URIs, and its url if one is given. The mock's PUT replaces
   * name/url too, so send back whatever isn't changing.
   */
  async updateRedirectUris(uris: string[], ownerToken: string, url?: string): Promise<void> {
    const path = `${this.url}/api/v1/apps/${encodeURIComponent(this.appId)}`;
    const headers = { authorization: `Bearer ${ownerToken}`, accept: "application/json" };
    const cur = await fetch(path, { headers });
    if (!cur.ok) throw new Error(`could not read the test app (HTTP ${cur.status})`);
    const app = (await cur.json()) as { name: string; url: string; feePercent?: number };
    const res = await fetch(path, {
      method: "PUT",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ name: app.name, url: url ?? app.url, redirectUris: uris, feePercent: app.feePercent }),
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
