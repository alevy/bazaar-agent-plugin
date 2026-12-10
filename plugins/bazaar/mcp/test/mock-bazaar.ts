import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";

export type MockBazaar = {
  url: string;
  devLogin(email: string): Promise<string>;
  close(): Promise<void>;
};

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });
}

function mockBin(): string {
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("@bzr/bazaar-mock/package.json");
  const pkg = require(pkgPath) as { bin: string | Record<string, string> };
  const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin.bzr;
  return join(dirname(pkgPath), rel);
}

export async function startMockBazaar(): Promise<MockBazaar> {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const cwd = await mkdtemp(join(tmpdir(), "bazaar-mock-"));
  const child = spawn(process.execPath, [mockBin(), "-p", String(port)], {
    cwd,
    stdio: "ignore",
  });
  let exited = false;
  child.once("exit", () => {
    exited = true;
  });

  const close = async () => {
    if (!exited) {
      const done = new Promise<void>((r) => child.once("exit", () => r()));
      child.kill("SIGTERM");
      await Promise.race([done, new Promise((r) => setTimeout(r, 3000))]);
      if (!exited) child.kill("SIGKILL");
    }
    await rm(cwd, { recursive: true, force: true });
  };

  const deadline = Date.now() + 60_000;
  for (;;) {
    if (exited) {
      await close();
      throw new Error("mock bazaar exited during startup");
    }
    try {
      await fetch(`${url}/api/v1/apps`);
      break;
    } catch {
      if (Date.now() > deadline) {
        await close();
        throw new Error("mock bazaar did not start in time");
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  return {
    url,
    close,
    async devLogin(email: string): Promise<string> {
      const handle = (email.split("@")[0].replace(/[^a-z0-9]/gi, "").toLowerCase() + "user").slice(0, 20);
      const res = await fetch(`${url}/api/v1/auth/dev-login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, handle, name: handle }),
      });
      if (!res.ok) throw new Error(`dev-login failed: ${res.status} ${await res.text()}`);
      return ((await res.json()) as { token: string }).token;
    },
  };
}
