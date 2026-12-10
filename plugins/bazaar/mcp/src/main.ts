import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { captureTokenViaLocalPage } from "./auth/connect-page.js";
import { PastedTokenProvider } from "./auth/pasted-token.js";
import { buildServer } from "./server.js";

// stdout carries MCP protocol frames only; anything we log goes to stderr.
// Tool arguments are never logged.
const server = buildServer(new PastedTokenProvider({ captureToken: captureTokenViaLocalPage }));
await server.connect(new StdioServerTransport());
console.error("bazaar MCP server ready");
