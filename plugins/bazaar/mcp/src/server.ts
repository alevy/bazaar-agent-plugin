import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthProvider } from "./auth/provider.js";
import { register as registerAccount } from "./tools/account.js";
import { register as registerApps } from "./tools/apps.js";
import { register as registerData } from "./tools/data.js";

export function buildServer(auth: AuthProvider): McpServer {
  const server = new McpServer({ name: "bazaar", version: "0.1.0" });
  const ctx = { auth };
  registerAccount(server, ctx);
  registerApps(server, ctx);
  registerData(server, ctx);
  return server;
}
