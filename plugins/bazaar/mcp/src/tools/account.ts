import { safe, text, type ToolModule } from "./format.js";

export const register: ToolModule = (server, { auth }) => {
  server.registerTool(
    "bazaar_connect",
    {
      description:
        "Connects to the user's Bazaar account. It opens a browser page where the user pastes their Bazaar token, so the token never goes through the chat; never ask the user to paste a token into the conversation. Use this first, or whenever another Bazaar tool says the connection is missing or expired.",
      inputSchema: {},
      annotations: { title: "Connect to Bazaar", readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    safe(async () => {
      const me = await auth.connect();
      return text(`Connected as ${me.name || me.id}`);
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
      const me = await (await auth.dashboard()).me();
      const orgs = me.orgs.length ? me.orgs.map((o) => `${o.name} (${o.id})`).join(", ") : "none";
      return text(`Name: ${me.name || "(none)"}\nId: ${me.id}\nOrganizations: ${orgs}`);
    }),
  );
};
