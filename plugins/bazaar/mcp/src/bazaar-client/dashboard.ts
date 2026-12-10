import { BazaarToolError } from "../errors.js";
import { request, throwIfErrorBody } from "./http.js";
import { pkce } from "./pkce.js";
import type { App, Me } from "./types.js";

type RawApp = Partial<App> & { id: string };

function toApp(a: RawApp): App {
  return {
    id: a.id,
    name: a.name ?? "",
    url: a.url ?? "",
    redirectUris: a.redirectUris ?? [],
    ownerId: a.ownerId ?? "",
    ownerType: a.ownerType === "org" ? "org" : "user",
  };
}

function jwtExpiryMs(token: string): number | undefined {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export class DashboardClient {
  constructor(
    private baseUrl: string,
    private token: string,
  ) {}

  private req<T>(method: string, path: string, json?: unknown): Promise<T> {
    return request<T>(this.baseUrl, this.token, method, path, { json });
  }

  async me(): Promise<Me> {
    const user = await this.req<{ id: string; name?: string; handle?: string; email?: string }>("GET", "/api/v1/users");
    const orgs = await this.req<{ id: string; name?: string }[]>("GET", "/api/v1/organizations");
    return {
      id: user.id,
      name: user.name || user.handle || "",
      email: user.email,
      orgs: (orgs ?? []).map((o) => ({ id: o.id, name: o.name ?? "" })),
    };
  }

  async listApps(): Promise<App[]> {
    return (await this.req<RawApp[]>("GET", "/api/v1/apps")).map(toApp);
  }

  async getApp(id: string): Promise<App> {
    return toApp(await this.req<RawApp>("GET", `/api/v1/apps/${encodeURIComponent(id)}`));
  }

  async createApp(i: { name: string; url: string; redirectUris: string[]; orgId?: string }): Promise<App> {
    const body: Record<string, unknown> = { name: i.name, url: i.url, redirectUris: i.redirectUris };
    if (i.orgId) body.orgId = i.orgId;
    return toApp(await this.req<RawApp>("POST", "/api/v1/apps", body));
  }

  /** The server's PUT replaces name/url/redirectUris, so merge the patch onto the current app. */
  async updateApp(id: string, patch: Partial<Pick<App, "name" | "url" | "redirectUris">>): Promise<App> {
    const cur = await this.getApp(id);
    const next = {
      name: patch.name ?? cur.name,
      url: patch.url ?? cur.url,
      redirectUris: patch.redirectUris ?? cur.redirectUris,
    };
    return toApp(await this.req<RawApp>("PUT", `/api/v1/apps/${encodeURIComponent(id)}`, next));
  }

  async deleteApp(id: string): Promise<void> {
    await this.req("DELETE", `/api/v1/apps/${encodeURIComponent(id)}`);
  }

  async authorizeApp(
    appId: string,
    redirectUri: string,
  ): Promise<{ token: string; dataUri: string; expiresAt?: number }> {
    const { verifier, challenge } = await pkce();
    const state = Math.random().toString(36).slice(2);
    const auth = await this.req<{ data?: { authorizationCode?: string } }>("POST", "/api/v1/oauth2/authorize", {
      client_id: appId,
      redirect_uri: redirectUri,
      response_type: "code",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
    throwIfErrorBody(auth, this.token);
    const code = auth?.data?.authorizationCode;
    if (!code) throw new BazaarToolError("unknown", "authorization returned no code");

    const tok = await request<{ access_token?: string; api_uri?: string }>(
      this.baseUrl,
      this.token,
      "POST",
      "/api/v1/oauth2/token",
      {
        auth: false,
        form: {
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: appId,
          code_verifier: verifier,
        },
      },
    );
    throwIfErrorBody(tok, this.token);
    if (!tok?.access_token) throw new BazaarToolError("unknown", "token exchange returned no token");
    return {
      token: tok.access_token,
      dataUri: (tok.api_uri || this.baseUrl).replace(/\/+$/, ""),
      expiresAt: jwtExpiryMs(tok.access_token),
    };
  }
}
