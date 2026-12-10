import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthProvider } from "./auth/provider.js";
import type { DevMockProvider } from "./dev/dev-provider.js";
import { register as registerAccount } from "./tools/account.js";
import { register as registerApps } from "./tools/apps.js";
import { register as registerData } from "./tools/data.js";
import { register as registerDev } from "./tools/dev.js";
import { safe, text } from "./tools/format.js";
import { register as registerGroups } from "./tools/groups.js";
import { register as registerSharing } from "./tools/sharing.js";

export function buildServer(auth: AuthProvider): McpServer {
  const server = new McpServer({ name: "bazaar", version: "0.1.0" });
  const ctx = { auth };
  registerAccount(server, ctx);
  registerApps(server, ctx);
  registerData(server, ctx);
  registerSharing(server, ctx);
  registerGroups(server, ctx);
  return server;
}

export const DEV_PREFIX = "Test copy (local mock): ";

/** The server's view that prefixes every tool description, so Claude can't mistake it for the real Bazaar. */
function prefixed(server: McpServer): McpServer {
  return new Proxy(server, {
    get(target, prop) {
      if (prop !== "registerTool") return Reflect.get(target, prop, target);
      return (name: string, config: { description?: string }, cb: unknown) =>
        (target.registerTool as (...a: unknown[]) => unknown)(
          name,
          { ...config, description: DEV_PREFIX + (config.description ?? "") },
          cb,
        );
    },
  });
}

/** The local test copy: data, sharing, groups and dev tools only. No app management, no bazaar_connect. */
export function buildDevServer(dev: DevMockProvider): McpServer {
  const real = new McpServer({ name: "bazaar-dev", version: "0.1.0" });
  const server = prefixed(real);
  const ctx = { auth: dev, dev };
  registerData(server, ctx);
  registerSharing(server, ctx);
  registerGroups(server, ctx);
  registerDev(server, ctx);
  server.registerTool(
    "bazaar_whoami",
    {
      description: "Shows which test person the test copy is acting as right now (see dev_as), and who the test people are.",
      inputSchema: {},
      annotations: { title: "Who am I (test copy)", readOnlyHint: true },
    },
    safe(async () => {
      const me = await (await dev.dashboard()).me();
      const people = dev.state().people.map((p) => p.name).join(", ");
      return text(`Test copy: acting as ${dev.current()} (user id ${me.id}). Test people: ${people}.`);
    }),
  );
  return real;
}
