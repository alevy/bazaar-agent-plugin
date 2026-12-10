import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, expect, it } from "vitest";

const EXPECTED = [
  "apps_create", "apps_delete", "apps_get", "apps_list", "apps_update", "bazaar_connect", "bazaar_whoami",
  "collection_delete", "collection_export", "collection_get", "collection_insert_many", "collection_query",
  "collection_update", "collections_list",
  "granted_list", "groups_add_member", "groups_create", "groups_list", "groups_remove_member", "links_create", "links_delete",
  "links_list", "permissions_grant", "permissions_list", "permissions_revoke",
];

// Anchor on this file, not process.cwd(), so the test works from any directory.
const pkgDir = join(import.meta.dirname, "..");

let cfg: string;
beforeAll(() => {
  cfg = mkdtempSync(join(tmpdir(), "bazaar-stdio-"));
  execFileSync("node", ["build.mjs"], { cwd: pkgDir, stdio: "pipe" });
}, 60_000);
afterAll(() => rmSync(cfg, { recursive: true, force: true }));

it("bundled server lists all tools over stdio with clean stderr", async () => {
  const transport = new StdioClientTransport({
    command: "node",
    args: [join(pkgDir, "dist", "server.js")],
    env: { ...(process.env as Record<string, string>), XDG_CONFIG_HOME: cfg },
    stderr: "pipe",
  });
  let err = "";
  transport.stderr?.on("data", (d) => (err += String(d)));
  const client = new Client({ name: "stdio-test", version: "0" });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...EXPECTED].sort());
  } finally {
    await client.close();
  }
  expect(err).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|Bearer |token=/i);
});
