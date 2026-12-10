#!/usr/bin/env node
// SessionStart hook: tells Claude which kind of environment this Bazaar session runs in, so the
// skills know whether a local Node toolchain can be used.
//
// Remote marker: CLAUDE_CODE_REMOTE="true" is "true in remote web environments and not set in the
// local CLI". Source: https://code.claude.com/docs/en/hooks.md (the "$CLAUDE_CODE_REMOTE" note under
// Persist environment variables); cloud sessions are described at
// https://code.claude.com/docs/en/claude-code-on-the-web.md. No other cloud marker is documented
// (CLAUDE_CODE_BRIDGE_SESSION_ID means a local session with Remote Control attached, so it is not one).
//
// Output: SessionStart JSON, hookSpecificOutput.additionalContext (same hooks.md page, "SessionStart
// decision control"). Never prints an env value, never touches the network, always exits 0.
//
// Test-only override: BAZAAR_EVAL_FORCE_ENV=local|remote|unknown, honoured ONLY when BAZAAR_EVAL=1.
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, join } from "node:path";

function onPath(cmd, path) {
  for (const dir of (path ?? "").split(delimiter)) {
    if (!dir) continue;
    try {
      const f = join(dir, cmd);
      if (!statSync(f).isFile()) continue;
      accessSync(f, constants.X_OK);
      return true;
    } catch {}
  }
  return false;
}

function classify(env) {
  const forced = env.BAZAAR_EVAL_FORCE_ENV;
  if (env.BAZAAR_EVAL === "1" && ["local", "remote", "unknown"].includes(forced)) return [forced, "forced by the eval harness"];
  if (env.CLAUDE_CODE_REMOTE === "true") return ["remote", "cloud session marker present"];
  if (onPath("node", env.PATH) && onPath("npx", env.PATH)) return ["local", "no cloud marker; node and npx found"];
  return ["unknown", "no cloud marker; node or npx not found"];
}

try {
  const [cls, why] = classify(process.env);
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `Bazaar dev environment: ${cls} (${why})` } }) + "\n",
  );
} catch {
  // never fail a session start
}
process.exit(0);
