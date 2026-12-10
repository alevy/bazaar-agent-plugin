import { DashboardClient } from "../bazaar-client/dashboard.js";
import type { Me } from "../bazaar-client/types.js";
import { config } from "../config.js";
import { clearCredentials, loadCredentials, saveCredentials, type Credentials } from "../credentials.js";
import { BazaarToolError } from "../errors.js";
import type { AuthProvider } from "./provider.js";

const SKEW_MS = 60_000;

export class PastedTokenProvider implements AuthProvider {
  constructor(private opts: { captureToken: () => Promise<string> }) {}

  private async creds(): Promise<Credentials> {
    const c = await loadCredentials();
    if (!c) throw new BazaarToolError("not_connected");
    if (!c.appTokens || typeof c.appTokens !== "object") c.appTokens = {};
    return c;
  }

  async dashboard(): Promise<DashboardClient> {
    const c = await this.creds();
    return new DashboardClient(config().baseUrl, c.dashboardToken);
  }

  async connect(): Promise<Me> {
    const token = await this.opts.captureToken();
    const baseUrl = config().baseUrl;
    const me = await new DashboardClient(baseUrl, token).me();
    await saveCredentials({ baseUrl, dashboardToken: token, userId: me.id, userName: me.name, appTokens: {} });
    return me;
  }

  async appSession(appId: string): Promise<{ token: string; dataUri: string }> {
    const c = await this.creds();
    const cached = c.appTokens[appId];
    if (cached && (cached.expiresAt === undefined || cached.expiresAt - SKEW_MS > Date.now())) {
      return { token: cached.token, dataUri: cached.dataUri };
    }
    const dash = new DashboardClient(config().baseUrl, c.dashboardToken);
    const app = await dash.getApp(appId);
    const redirectUri = app.redirectUris[0];
    if (!redirectUri) {
      throw new BazaarToolError(
        "bad_request",
        `app ${appId} has no redirect URIs, so a session can't be authorized; add one with apps_update`,
      );
    }
    const s = await dash.authorizeApp(appId, redirectUri);
    // Re-read so a concurrent change to other apps' tokens isn't clobbered.
    const fresh = (await loadCredentials()) ?? c;
    if (!fresh.appTokens || typeof fresh.appTokens !== "object") fresh.appTokens = {};
    fresh.appTokens[appId] = { token: s.token, dataUri: s.dataUri, expiresAt: s.expiresAt };
    await saveCredentials(fresh);
    return { token: s.token, dataUri: s.dataUri };
  }

  async invalidateAppSession(appId: string): Promise<void> {
    const c = await loadCredentials();
    if (!c || !c.appTokens || typeof c.appTokens !== "object" || !(appId in c.appTokens)) return;
    delete c.appTokens[appId];
    await saveCredentials(c);
  }

  async disconnect(): Promise<void> {
    await clearCredentials();
  }
}
