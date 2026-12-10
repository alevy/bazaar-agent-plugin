import { basename, join } from "node:path";
import { DashboardClient } from "../bazaar-client/dashboard.js";
import type { App, Me } from "../bazaar-client/types.js";
import { BazaarToolError } from "../errors.js";
import type { AuthProvider, ConnectState } from "../auth/provider.js";
import { MockProcess } from "./mock-process.js";
import { addressesFor, emailFor, handleFor, isYou, requireSlug, YOU } from "./people.js";

/** Where the mock usually listens; another free port is used if it's taken. */
export const DEFAULT_MOCK_PORT = 3377;
export const RESET_MESSAGE =
  "The test copy restarted or stopped — test data and logins were reset. Run dev_start again.";
export const NOT_STARTED_MESSAGE = "The test copy isn't running yet. Run dev_start first.";

export type DevState = {
  mockUrl: string;
  appId: string;
  people: { name: string; id: string; email: string; addresses: string[] }[];
};

type Person = { name: string; id: string; email: string; token: string; addresses: string[] };

/** True for localhost, *.localhost, 127.0.0.0/8 and ::1. */
export function isLoopbackUrl(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    /^127(\.\d{1,3}){3}$/.test(host) ||
    host === "[::1]" ||
    host === "::1"
  );
}

/** The test app's id: `local-<project dir name>`, kept to a-z, 0-9, - and _. */
export function mockAppId(projectDir: string): string {
  const name = basename(projectDir)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `local-${name || "app"}`;
}

/**
 * The dashboard as a test person sees it in the test copy: the test app is the only app (each
 * person works in their own data in it), and the user's name reads as the test person's.
 */
class DevDashboardClient extends DashboardClient {
  constructor(
    baseUrl: string,
    token: string,
    private readonly testApp: App,
    private readonly person: Person,
  ) {
    super(baseUrl, token);
  }

  override async me(): Promise<Me> {
    return { ...(await super.me()), name: this.person.name };
  }

  override async listApps(): Promise<App[]> {
    return [this.testApp];
  }

  override async getApp(id: string): Promise<App> {
    if (id !== this.testApp.id) throw new BazaarToolError("not_found", `the test copy only has the app ${this.testApp.id}`);
    return this.testApp;
  }
}

/**
 * Runs a local Bazaar mock for one project and acts as one of its test people at a time. Test
 * tokens live in memory only: they die with the mock, so nothing is saved to disk.
 */
export class DevMockProvider implements AuthProvider {
  readonly projectDir: string;
  private mock?: MockProcess;
  private devPort = 0;
  private app?: App;
  private people: Person[] = [];
  private acting = YOU;
  private sessions = new Map<string, { token: string; dataUri: string }>();
  /** The mock went away (crash or dev_stop) since it was last started. */
  private reset = false;
  /** Serializes start/addPeople/stop. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(o: { projectDir: string }) {
    this.projectDir = o.projectDir;
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  get running(): boolean {
    return this.mock !== undefined;
  }

  /** True if an earlier test copy went away in this session (its data and logins are gone). */
  get wasReset(): boolean {
    return this.reset;
  }

  private requireMock(): MockProcess {
    if (this.mock) return this.mock;
    throw new BazaarToolError("bad_request", this.reset ? RESET_MESSAGE : NOT_STARTED_MESSAGE);
  }

  state(): DevState {
    const mock = this.requireMock();
    return {
      mockUrl: mock.url,
      appId: this.app!.id,
      people: this.people.map(({ name, id, email, addresses }) => ({ name, id, email, addresses })),
    };
  }

  /** Start the mock with these people ("you" is always first). If it's already up, returns its state unchanged. */
  start(people: string[], devPort: number): Promise<DevState> {
    return this.serial(async () => {
      if (this.mock) return this.state();
      const configured = process.env.BAZAAR_URL;
      if (configured && !isLoopbackUrl(configured)) {
        throw new BazaarToolError(
          "local",
          "The test copy only runs on this computer, but BAZAAR_URL points somewhere else, so it won't start.",
        );
      }
      const names = withYou(people);
      const addresses = addressesFor(names, devPort);
      const appId = mockAppId(this.projectDir);
      const mock = await MockProcess.start({
        appId,
        appUrl: `http://localhost:${devPort}/`,
        redirectUris: names.flatMap((n) => addresses[n]!),
        ownerEmail: emailFor(YOU),
        preferredPort: DEFAULT_MOCK_PORT,
        cwd: join(this.projectDir, ".bazaar-dev", "mock"),
      });
      if (!isLoopbackUrl(mock.url)) {
        await mock.stop();
        throw new BazaarToolError("local", "The test copy must run on this computer only.");
      }
      try {
        const loggedIn: Person[] = [];
        for (const n of names) loggedIn.push(await this.login(mock.url, n, addresses[n]!));
        const owner = loggedIn[0]!;
        const app = await new DashboardClient(mock.url, owner.token).getApp(appId);
        this.mock = mock;
        this.app = app;
        this.people = loggedIn;
        this.devPort = devPort;
        this.acting = YOU;
        this.sessions.clear();
        mock.onExit(() => {
          if (this.mock !== mock) return;
          this.clear();
          this.reset = true;
        });
        return this.state();
      } catch (e) {
        await mock.stop();
        throw e;
      }
    });
  }

  /** Add test people to the running mock: logs them in and registers their addresses. No restart. */
  addPeople(names: string[]): Promise<DevState> {
    return this.serial(async () => {
      const mock = this.requireMock();
      const fresh: string[] = [];
      for (const n of names) {
        const s = requireSlug(n);
        if (this.people.some((p) => requireSlug(p.name) === s) || fresh.some((f) => requireSlug(f) === s)) continue;
        fresh.push(n.trim());
      }
      if (!fresh.length) return this.state();
      const addresses = addressesFor(fresh, this.devPort);
      const added: Person[] = [];
      for (const n of fresh) added.push(await this.login(mock.url, n, addresses[n]!));
      const all = [...this.people, ...added];
      await mock.updateRedirectUris(
        all.flatMap((p) => p.addresses),
        this.people[0]!.token,
      );
      this.people = all;
      this.app = { ...this.app!, redirectUris: all.flatMap((p) => p.addresses) };
      return this.state();
    });
  }

  /** Later data, sharing and group calls act as this person. */
  actAs(person: string): void {
    this.requireMock();
    const p = this.find(person);
    if (!p) {
      throw new BazaarToolError(
        "bad_request",
        `there's no test person called "${person}"; the test people are ${this.people.map((x) => x.name).join(", ")}`,
      );
    }
    this.acting = p.name;
  }

  current(): string {
    return this.acting;
  }

  /** Stop the mock. Its data is gone. */
  stop(): Promise<void> {
    return this.serial(async () => {
      const mock = this.mock;
      if (!mock) return;
      this.clear();
      this.reset = true;
      await mock.stop();
    });
  }

  private clear(): void {
    this.mock = undefined;
    this.app = undefined;
    this.people = [];
    this.sessions.clear();
    this.acting = YOU;
  }

  private find(name: string): Person | undefined {
    const s = name.trim().toLowerCase();
    return (
      this.people.find((p) => p.name.toLowerCase() === s) ??
      this.people.find((p) => requireSlug(p.name) === (requireSlug(name) || s))
    );
  }

  private person(): Person {
    this.requireMock();
    return this.find(this.acting) ?? this.people[0]!;
  }

  /** Log a test person in on the mock (creating them on first use). */
  private async login(url: string, name: string, addresses: string[]): Promise<Person> {
    const email = emailFor(name);
    const display = isYou(name) ? YOU : name.replace(/\([^)]*\)/g, "").trim() || name;
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await fetch(`${url}/api/v1/auth/dev-login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, handle: handleFor(name, attempt), name: display }),
      });
      if (res.status === 400 && attempt < 4) continue; // handle taken or reserved: try another
      if (!res.ok) throw new BazaarToolError("unknown", `couldn't log ${name} in to the test copy (HTTP ${res.status})`);
      const { token, user } = (await res.json()) as { token: string; user: { id: string } };
      return { name: isYou(name) ? YOU : name.trim(), id: user.id, email, token, addresses };
    }
    throw new BazaarToolError("unknown", `couldn't log ${name} in to the test copy`);
  }

  // ---- AuthProvider: everything acts as the current test person ----

  async dashboard(): Promise<DashboardClient> {
    const p = this.person();
    return new DevDashboardClient(this.mock!.url, p.token, this.app!, p);
  }

  async appSession(appId: string): Promise<{ token: string; dataUri: string }> {
    const p = this.person();
    if (appId !== this.app!.id) {
      throw new BazaarToolError("not_found", `the test copy only has the app ${this.app!.id}`);
    }
    const cached = this.sessions.get(p.name);
    if (cached) return cached;
    const mock = this.mock!;
    const s = await new DashboardClient(mock.url, p.token).authorizeApp(appId, p.addresses[0]!);
    // The mock may have gone away while we were authorizing.
    if (this.mock !== mock) throw new BazaarToolError("bad_request", RESET_MESSAGE);
    const session = { token: s.token, dataUri: s.dataUri };
    this.sessions.set(p.name, session);
    return session;
  }

  async invalidateAppSession(_appId: string): Promise<void> {
    this.sessions.delete(this.acting);
  }

  async startConnect(): Promise<ConnectState> {
    return { status: "connected", me: await (await this.dashboard()).me() };
  }

  waitForConnect(_ms: number): Promise<ConnectState> {
    return this.startConnect();
  }

  pendingConnectUrl(): string | undefined {
    return undefined;
  }

  /** Nothing to forget: test logins live only as long as the mock. */
  async disconnect(): Promise<void> {}
}

/** "you" first, then the rest in order, without repeats (by slug). */
function withYou(people: string[]): string[] {
  const out = [YOU];
  const seen = new Set([YOU]);
  for (const p of people) {
    const s = requireSlug(p);
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(p.trim());
  }
  return out;
}

/**
 * Stop the provider's mock when the MCP host closes our stdin. The live mock child would
 * otherwise keep this process (and itself) running after the host has gone.
 */
export function stopOnStdinClose(
  provider: Pick<DevMockProvider, "stop">,
  stdin: NodeJS.ReadableStream = process.stdin,
  then: () => void = () => process.exit(0),
): void {
  let done = false;
  const onClose = () => {
    if (done) return;
    done = true;
    void provider.stop().finally(then);
  };
  stdin.once("end", onClose);
  stdin.once("close", onClose);
}
