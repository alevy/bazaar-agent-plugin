import { z } from "zod";
import { BazaarToolError } from "../errors.js";
import { safe, text, type ToolModule } from "./format.js";

const PASTE = "Paste your Bazaar token there — never in this chat. Tell me when you're done.";
const opened = (url: string, lead = "A page is open") => `${lead} in your browser (if it didn't open, visit ${url}). ${PASTE}`;

export const register: ToolModule = (server, { auth }) => {
  server.registerTool(
    "bazaar_connect",
    {
      description:
        "Connects to the user's Bazaar account in two steps. The first call opens a local browser page where the user pastes their Bazaar token (so the token never goes through the chat) and returns right away with the page's URL; show the user that URL. Never ask the user to paste a token into the conversation. When the user says they are done, call bazaar_connect again: it says whether the connection succeeded, is still waiting, or failed (in which case it opens a new page). Call once without waitSeconds to get the link, show the link to the user in your reply, then call again with waitSeconds: 120 so you notice the paste automatically. Use this first, or whenever another Bazaar tool says the connection is missing or expired.",
      inputSchema: {
        waitSeconds: z
          .number()
          .int()
          .min(0)
          .max(120)
          .default(0)
          .describe("Seconds to wait for the token to be pasted before returning (0 = return at once)"),
      },
      annotations: { title: "Connect to Bazaar", readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    safe(async ({ waitSeconds }) => {
      let s = await auth.startConnect();
      if (waitSeconds > 0 && (s.status === "pending" || s.status === "checking")) {
        s = await auth.waitForConnect(waitSeconds * 1000);
      }
      switch (s.status) {
        case "checking":
          return text("Got the token — checking it with Bazaar; ask me again in a moment.");
        case "connected":
          return text(`Connected as ${s.me.name || s.me.id}.`);
        case "pending":
          return text(
            s.started
              ? opened(s.url)
              : `Still waiting for the token to be pasted at ${s.url}. ${PASTE}`,
          );
        case "failed":
          return text(`${s.message} ${opened(s.url, "I opened a new page")}`);
      }
    }),
  );

  server.registerTool(
    "bazaar_whoami",
    {
      description: "Shows the connected Bazaar user's name, id and organizations. Use it to check who is connected or to find an organization id.",
      inputSchema: {},
      annotations: { title: "Who am I", readOnlyHint: true },
    },
    safe(async () => {
      let me;
      try {
        me = await (await auth.dashboard()).me();
      } catch (e) {
        const url = auth.pendingConnectUrl();
        if (url && e instanceof BazaarToolError && (e.kind === "not_connected" || e.kind === "expired")) {
          return text(`Not connected yet: still waiting for the token page at ${url}. Try again once the token has been pasted there.`);
        }
        throw e;
      }
      const orgs = me.orgs.length ? me.orgs.map((o) => `${o.name} (${o.id})`).join(", ") : "none";
      return text(`Name: ${me.name || "(none)"}\nId: ${me.id}\nOrganizations: ${orgs}`);
    }),
  );
};
