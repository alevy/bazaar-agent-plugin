// Starts a local @bzr/bazaar-mock (the devDependency of plugins/bazaar/mcp) for one eval run.
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { openSync, closeSync } from "node:fs";

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function mockBin(mcpDir) {
  const require = createRequire(join(mcpDir, "package.json"));
  const pkgPath = require.resolve("@bzr/bazaar-mock/package.json");
  const pkg = require(pkgPath);
  const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin.bzr;
  return join(dirname(pkgPath), rel);
}

/** Returns { url, devLogin({email, handle, name}), close() }. logFile receives the mock's output. */
export async function startMock({ mcpDir, logFile }) {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const cwd = await mkdtemp(join(tmpdir(), "bazaar-eval-mock-"));
  const fd = openSync(logFile, "a");
  const child = spawn(process.execPath, [mockBin(mcpDir), "-p", String(port)], { cwd, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  let exited = false;
  child.once("exit", () => (exited = true));

  const close = async () => {
    if (!exited) {
      const done = new Promise((r) => child.once("exit", r));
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
      throw new Error(`mock bazaar exited during startup (see ${logFile})`);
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
    /** POST /api/v1/auth/dev-login; handle must be at least 4 characters. */
    async devLogin({ email, handle, name }) {
      const res = await fetch(`${url}/api/v1/auth/dev-login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, handle, name }),
      });
      if (!res.ok) throw new Error(`dev-login failed: ${res.status} ${await res.text()}`);
      return res.json(); // { token, user: { id, name, ... } }
    },
  };
}
