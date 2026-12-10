import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthProvider } from "../auth/provider.js";
import { DataClient } from "../bazaar-client/data.js";
import { BazaarToolError, userMessage } from "../errors.js";

export type ToolContext = { auth: AuthProvider };
export type ToolModule = (server: McpServer, ctx: ToolContext) => void;
export type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

export const text = (t: string): ToolResult => ({ content: [{ type: "text", text: t }] });
export const json = (v: unknown): ToolResult => text(JSON.stringify(v, null, 2));

/** Wrap a handler so any error becomes an isError result with a user-facing message (never a stack trace). */
export function safe<A>(fn: (args: A) => Promise<ToolResult>): (args: A) => Promise<ToolResult> {
  return async (args) => {
    try {
      return await fn(args);
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: userMessage(e) }] };
    }
  };
}

const isExpired = (e: unknown) => e instanceof BazaarToolError && e.kind === "expired";

/**
 * Run `fn` against the data API of one of the user's apps. If the app token is rejected as expired,
 * drops it and retries the whole connect+fn once.
 */
export async function withData<T>(ctx: ToolContext, appId: string, fn: (d: DataClient) => Promise<T>): Promise<T> {
  const apps = await (await ctx.auth.dashboard()).listApps();
  if (!apps.some((a) => a.id === appId)) throw new BazaarToolError("not_found", "not one of your apps");

  const attempt = async (): Promise<T> => {
    const session = await ctx.auth.appSession(appId);
    const data = await DataClient.connect(session);
    try {
      return await fn(data);
    } finally {
      data.close();
    }
  };
  try {
    return await attempt();
  } catch (e) {
    if (!isExpired(e)) throw e;
    await ctx.auth.invalidateAppSession(appId);
    return await attempt();
  }
}
