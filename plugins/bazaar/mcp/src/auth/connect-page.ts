import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { config } from "../config.js";
import { BazaarToolError } from "../errors.js";

const MAX_BODY_BYTES = 16 * 1024;
const DEFAULT_TIMEOUT_MS = 300_000;

export interface CaptureOptions {
  timeoutMs?: number;
  open?: (url: string) => void;
  baseUrl?: string;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function defaultOpen(url: string): void {
  const [cmd, args]: [string, string[]] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // The URL is on stderr; the user can open it by hand.
  }
}

function formPage(baseUrl: string, error?: string): string {
  const base = escapeHtml(baseUrl);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Connect Bazaar</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{font:16px system-ui,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1rem}
code{background:#eee;padding:.1em .3em;border-radius:3px}input[type=password]{width:100%;padding:.5rem;margin:.5rem 0}
.err{color:#b00020}</style></head><body>
<h1>Connect Bazaar</h1>
${error ? `<p class="err">${escapeHtml(error)}</p>` : ""}
<ol>
<li>Open <a href="${base}" target="_blank" rel="noreferrer">${base}</a> and log in.</li>
<li>Press F12 (Mac: &#8997;&#8984;I), open Console, type <code>copy(localStorage.token)</code> and press Enter.</li>
<li>Paste here.</li>
</ol>
<form method="post" autocomplete="off">
<input type="password" name="token" autocomplete="off" autofocus placeholder="Paste token">
<button type="submit">Connect</button>
</form>
<p><small>Safari: enable the Develop menu in Settings &gt; Advanced, then use Develop &gt; Show JavaScript Console.
Firefox: if pasting into the console is blocked, type <code>allow pasting</code> first; if the console shows no
clipboard result, run <code>localStorage.token</code> and copy the printed value.</small></p>
</body></html>`;
}

const DONE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Connected</title></head>
<body style="font:16px system-ui,sans-serif;max-width:36rem;margin:3rem auto"><h1>Connected</h1>
<p>Connected &mdash; you can close this tab and return to Claude.</p></body></html>`;

function send(res: ServerResponse, status: number, html: string, onDone?: () => void): void {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  res.end(html, onDone);
}

function notFound(res: ServerResponse): void {
  res.writeHead(404, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
  res.end("Not found");
}

/** Read the body, or return null (after replying 413) when it exceeds the limit. */
function readBody(req: IncomingMessage, res: ServerResponse): Promise<string | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let over = false;
    req.on("data", (c: Buffer) => {
      if (over) return;
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        over = true;
        chunks.length = 0;
        res.writeHead(413, { "Content-Type": "text/plain", Connection: "close", "Cache-Control": "no-store" });
        res.end("Request too large");
        resolve(null);
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!over) resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", () => resolve(null));
  });
}

/**
 * Serve a one-time local page on 127.0.0.1 where the user pastes their Bazaar
 * dashboard token. Resolves with the trimmed token on the first valid post.
 * The token and request body are never logged.
 */
export function captureTokenViaLocalPage(opts: CaptureOptions = {}): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const open = opts.open ?? defaultOpen;
  const baseUrl = opts.baseUrl ?? config().baseUrl;
  const path = "/" + randomBytes(16).toString("hex");

  return new Promise<string>((resolve, reject) => {
    let finished = false;
    let timer: NodeJS.Timeout | undefined;

    const server = createServer(async (req, res) => {
      const pathname = (req.url ?? "").split("?")[0];
      if (finished || pathname !== path) return notFound(res);
      if (req.method === "GET") return send(res, 200, formPage(baseUrl));
      if (req.method !== "POST") return notFound(res);

      const body = await readBody(req, res);
      if (body === null) return;
      const token = (new URLSearchParams(body).get("token") ?? "").trim();
      if (!token) return send(res, 400, formPage(baseUrl, "Please paste your token before submitting."));

      finished = true;
      send(res, 200, DONE_PAGE, () => shutdown());
      resolve(token);
    });

    function shutdown(): void {
      if (timer) clearTimeout(timer);
      server.close();
      server.closeAllConnections();
    }

    server.on("error", (e) => {
      finished = true;
      shutdown();
      reject(new BazaarToolError("unknown", `Could not start connect page (${(e as NodeJS.ErrnoException).code ?? "error"})`));
    });

    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      const url = `http://127.0.0.1:${port}${path}`;
      timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        shutdown();
        reject(new BazaarToolError("bad_request", "Connect page timed out waiting for the token. Run bazaar_connect again."));
      }, timeoutMs);
      process.stderr.write(`Bazaar connect page: ${url}\n`);
      try {
        open(url);
      } catch {
        // The URL is on stderr.
      }
    });
  });
}
