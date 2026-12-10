import { BazaarApp } from "@bzr/bazaar";
import config from "../bazaar.json";

/**
 * The Bazaar address the app talks to. Always set explicitly: in dev the SDK would otherwise
 * default to the mock. With the local test copy (a loopback VITE_BAZAAR_URI, dev only), the host is
 * swapped for the page's own, so dana.localhost:5173 logs in at dana.localhost:<mock port>: each
 * test person gets their own login on the test copy instead of sharing one.
 */
export function bazaarUriFor(configured: string | undefined, dev: boolean, pageHost: string): string {
  if (!configured) return "https://cloud.bzr.dev";
  if (!dev) return configured;
  const u = new URL(configured);
  if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") return configured;
  u.hostname = pageHost;
  return u.origin;
}

export const BAZAAR_URI = bazaarUriFor(import.meta.env.VITE_BAZAAR_URI, import.meta.env.DEV, window.location.hostname);

export const bzr = new BazaarApp({
  appId: import.meta.env.VITE_BAZAAR_APP_ID || config.appId,
  loginRedirectUri: window.location.origin + import.meta.env.BASE_URL,
  bazaarUri: BAZAAR_URI,
});

/** Shows a login button until the user is logged in, then calls onReady (once per login). */
export function requireLogin(onReady: () => void): void {
  const root = document.getElementById("app")!;
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    onReady();
  };
  const showLogin = (message?: string) => {
    root.innerHTML = "";
    const p = document.createElement("p");
    p.textContent = message ?? "Please log in to continue.";
    const btn = document.createElement("button");
    btn.textContent = "Log in with Bazaar";
    btn.onclick = () => void bzr.login();
    root.append(p, btn);
  };

  bzr.onLogin(async () => start());
  bzr.onLoginError(async (_b, message) => showLogin(message ?? "Login failed. Please try again."));
  if (bzr.isLoggedIn()) start();
  else showLogin();
}
