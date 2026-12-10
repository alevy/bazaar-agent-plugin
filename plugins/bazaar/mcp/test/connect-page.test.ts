import { beforeEach, describe, expect, it, vi } from "vitest";
import { captureTokenViaLocalPage } from "../src/auth/connect-page.js";
import { BazaarToolError } from "../src/errors.js";

function start(opts: { timeoutMs?: number } = {}) {
  let resolveUrl!: (u: string) => void;
  const urlP = new Promise<string>((r) => (resolveUrl = r));
  const p = captureTokenViaLocalPage({ ...opts, open: (u) => resolveUrl(u), baseUrl: "https://example.test" });
  return { p, urlP };
}
const post = (url: string, body: string) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });

describe("captureTokenViaLocalPage", () => {
  beforeEach(() => {
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  });

  it("resolves with the posted token (trimmed) and closes the server", async () => {
    const { p, urlP } = start();
    const url = await urlP;
    expect(new URL(url).hostname).toBe("127.0.0.1");
    expect(new URL(url).pathname).toMatch(/^\/[0-9a-f]{32}$/);
    const res = await post(url, "token=" + encodeURIComponent("  abc.def.ghi \n"));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("you can close this tab");
    expect(await p).toBe("abc.def.ghi");
    await expect(fetch(url)).rejects.toThrow();
  });

  it("serves the form with security headers and instructions", async () => {
    const { p, urlP } = start();
    const url = await urlP;
    const res = await fetch(url);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    const html = await res.text();
    expect(html).toContain("copy(localStorage.token)");
    expect(html).toContain('type="password"');
    expect(html).toContain("https://example.test");
    await post(url, "token=x");
    await p;
  });

  it("404s wrong paths and methods without resolving", async () => {
    const { p, urlP } = start();
    const url = await urlP;
    const origin = new URL(url).origin;
    let settled = false;
    p.then(() => (settled = true), () => (settled = true));
    expect((await fetch(origin + "/wrong")).status).toBe(404);
    expect((await post(origin + "/wrong", "token=evil")).status).toBe(404);
    expect((await fetch(url, { method: "PUT", body: "token=evil" })).status).toBe(404);
    await new Promise((r) => setTimeout(r, 20));
    expect(settled).toBe(false);
    await post(url, "token=good");
    expect(await p).toBe("good");
  });

  it("rejects an empty token and re-shows the form", async () => {
    const { p, urlP } = start();
    const url = await urlP;
    let settled = false;
    p.then(() => (settled = true), () => (settled = true));
    const res = await post(url, "token=%20%20");
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain('type="password"');
    expect(html).toContain("Please paste");
    await new Promise((r) => setTimeout(r, 20));
    expect(settled).toBe(false);
    await post(url, "token=ok");
    await p;
  });

  it("rejects oversized bodies", async () => {
    const { p, urlP } = start();
    const url = await urlP;
    const res = await post(url, "token=" + "a".repeat(40_000)).catch(() => null);
    if (res) expect(res.status).toBe(413);
    await post(url, "token=ok");
    expect(await p).toBe("ok");
  });

  it("times out and frees the port", async () => {
    const { p, urlP } = start({ timeoutMs: 50 });
    const url = await urlP;
    const err = await p.catch((e) => e);
    expect(err).toBeInstanceOf(BazaarToolError);
    expect(err.kind).toBe("bad_request");
    expect(err.message).toContain("timed out");
    await expect(fetch(url)).rejects.toThrow();
  });

  it("supports two sequential captures", async () => {
    for (const t of ["one", "two"]) {
      const { p, urlP } = start();
      await post(await urlP, "token=" + t);
      expect(await p).toBe(t);
    }
  });
});
