import { afterEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { BazaarToolError, fromBazaarErrorType, userMessage } from "../src/errors.js";

describe("errors", () => {
  it("expired and not_connected tell the user to run bazaar_connect", () => {
    expect(userMessage(new BazaarToolError("expired"))).toContain("bazaar_connect");
    expect(userMessage(new BazaarToolError("not_connected"))).toContain("bazaar_connect");
  });

  it("maps Bazaar error types to kinds", () => {
    expect(fromBazaarErrorType(2)).toBe("no_permission");
    expect(fromBazaarErrorType(6)).toBe("already_exists");
    expect(fromBazaarErrorType(0)).toBe("bad_request");
    expect(fromBazaarErrorType(22)).toBe("rate_limited");
    expect(fromBazaarErrorType(999)).toBe("unknown");
  });

  it("returns a generic message for unknown errors without the stack", () => {
    const e = new Error("x");
    const msg = userMessage(e);
    expect(msg).not.toContain("at ");
    expect(msg).not.toContain(e.stack ?? "never");
    expect(msg.length).toBeGreaterThan(0);
  });
});

describe("config", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("strips a trailing slash from BAZAAR_URL", () => {
    process.env.BAZAAR_URL = "https://x.test/";
    expect(config().baseUrl).toBe("https://x.test");
  });

  it("defaults to the hosted cloud", () => {
    delete process.env.BAZAAR_URL;
    expect(config().baseUrl).toBe("https://cloud.bzr.dev");
  });

  it("uses XDG_CONFIG_HOME for configDir", () => {
    process.env.XDG_CONFIG_HOME = "/tmp/xdg";
    expect(config().configDir).toBe("/tmp/xdg/bazaar-mcp");
  });
});
