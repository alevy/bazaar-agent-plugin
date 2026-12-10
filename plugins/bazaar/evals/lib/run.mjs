#!/usr/bin/env node
// Runs one scenario (evals/scenarios/**/*.md) against the bazaar plugin. See evals/README.md.
//   node run.mjs <scenario.md> [--without-skill <name>] [--model <model>] [--keep]
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "./frontmatter.mjs";
import { startMock } from "./mock.mjs";
import { readTrace, renderTurn, renderWorkspace } from "./transcript.mjs";

const EVALS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = resolve(EVALS, "..");
const MCP = join(PLUGIN, "mcp");

const DEFAULTS = { max_turns: 25, timeout_seconds: 1800, model: "sonnet", judge_model: "sonnet" };
const SETUPS = ["none", "mock-connected", "app-repo"];
const KEYS = {
  skill: "string",
  prompt: "string",
  followups: "list",
  setup: "string",
  pass: "list",
  fail_if: "list",
  fixture: "list",
  setup_script: "string",
  stubs: "list",
  allow_tools: "list",
  disallow_tools: "list",
  max_turns: "number",
  timeout_seconds: "number",
  model: "string",
  network: "list",
};
// The tools every session under test may use (README: "Tools"), plus the plugin's MCP tools.
const BASE_TOOLS = ["Read", "Write", "Edit", "Glob", "Grep", "Skill", "Bash(npm *)", "Bash(npx *)", "Bash(git *)", "Bash(ls *)"];
// Built-ins no session under test gets: subagents would hide work from the transcript, and
// web access is off (network for Bash is the sandbox's `network` list).
const BASE_DISALLOWED = ["Agent", "Task", "WebFetch", "WebSearch"];
// The persona the seeded mock account belongs to.
const USER = { email: "aaron@example.com", handle: "aaron", name: "Aaron" };

class HarnessError extends Error {}
/** Abort the run (cleanup still happens in main's finally). */
function die(msg) {
  throw new HarnessError(msg);
}
const log = (msg) => console.error(`[eval] ${msg}`);

// ---------- arguments and scenario ----------

function parseArgs(argv) {
  const a = { keep: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--without-skill") a.withoutSkill = argv[++i] ?? die("--without-skill needs a skill name");
    else if (v === "--model") a.model = argv[++i] ?? die("--model needs a value");
    else if (v === "--keep") a.keep = true;
    else if (v === "-h" || v === "--help") {
      console.log("usage: run.sh <scenario.md> [--without-skill <name>] [--model <model>] [--keep]");
      process.exit(0);
    } else if (v.startsWith("-")) die(`unknown option ${v}`);
    else if (!a.scenario) a.scenario = v;
    else die(`unexpected argument ${v}`);
  }
  if (!a.scenario) die("usage: run.sh <scenario.md> [--without-skill <name>] [--model <model>] [--keep]");
  if (a.withoutSkill && !/^[A-Za-z0-9._-]+$/.test(a.withoutSkill)) die("--without-skill takes a skill directory name");
  return a;
}

function loadScenario(file) {
  const { data } = parseFrontmatter(readFileSync(file, "utf8"), file);
  for (const [k, v] of Object.entries(data)) {
    const want = KEYS[k];
    if (!want) die(`${file}: unknown key "${k}" (expected one of ${Object.keys(KEYS).join(", ")})`);
    if (want === "list" && typeof v === "string") data[k] = [v];
    else if (want === "list" ? !Array.isArray(data[k]) : typeof v !== want) die(`${file}: "${k}" must be a ${want}`);
  }
  for (const k of ["skill", "prompt"]) if (!data[k]) die(`${file}: "${k}" is required`);
  if (!data.pass?.length && !data.fail_if?.length) die(`${file}: needs at least one "pass" or "fail_if" criterion`);
  data.setup ??= "none";
  if (!SETUPS.includes(data.setup)) die(`${file}: setup must be one of ${SETUPS.join(" | ")}`);
  data.followups ??= [];
  data.pass ??= [];
  data.fail_if ??= [];
  return data;
}

function subst(text, vars) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (k in vars ? vars[k] : die(`no value for ${m} (set it from setup_script via $EVAL_VARS)`)));
}

// ---------- environment ----------

function writeCredentials(xdg, cred) {
  const dir = join(xdg, "bazaar-mcp");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, "credentials.json"), JSON.stringify(cred, null, 2), { mode: 0o600 });
}

function stagePlugin(dest, { withoutSkill, bazaarUrl, xdg }) {
  cpSync(PLUGIN, dest, {
    recursive: true,
    filter: (src) => {
      const rel = relative(PLUGIN, src);
      return !(rel === "evals" || rel.startsWith(`evals/`) || rel.split("/").includes("node_modules") || rel === ".git");
    },
  });
  if (withoutSkill) {
    const dir = join(dest, "skills", withoutSkill);
    if (existsSync(dir)) rmSync(dir, { recursive: true });
    else log(`note: skills/${withoutSkill} does not exist; the without-skill run equals the with run`);
  }
  if (!existsSync(join(dest, "mcp", "dist", "server.js"))) die("plugins/bazaar/mcp/dist/server.js is missing; run `npm run build` in plugins/bazaar/mcp");
  // Point every MCP server of the plugin at the mock, in the staged .mcp.json itself, so the
  // server cannot fall back to its default (cloud) URL whatever env the session passes on.
  const mcpFile = join(dest, ".mcp.json");
  const cfg = JSON.parse(readFileSync(mcpFile, "utf8"));
  const servers = Object.keys(cfg.mcpServers ?? {});
  for (const s of servers) {
    cfg.mcpServers[s].env = { ...(cfg.mcpServers[s].env ?? {}), BAZAAR_URL: bazaarUrl, XDG_CONFIG_HOME: xdg };
  }
  writeFileSync(mcpFile, JSON.stringify(cfg, null, 2));
  // Guard: never let a run reach the real cloud.
  const check = JSON.parse(readFileSync(mcpFile, "utf8"));
  for (const s of servers) if (check.mcpServers[s].env.BAZAAR_URL !== bazaarUrl) die("failed to point the MCP server at the mock");
  const name = JSON.parse(readFileSync(join(dest, ".claude-plugin", "plugin.json"), "utf8")).name;
  return { name, servers };
}

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.status !== 0) die(`${cmd} ${args.join(" ")} failed (${r.status}): ${r.stderr || r.stdout}`);
  return r.stdout;
}

function gitCommitAll(dir) {
  const git = (...args) =>
    sh("git", ["-c", "user.name=Aaron", "-c", "user.email=aaron@example.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "-c", "init.defaultBranch=main", ...args], {
      cwd: dir,
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
    });
  if (!existsSync(join(dir, ".git"))) git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "Initial commit");
}

function readVars(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) vars[m[1]] = m[2];
  }
  return vars;
}

// ---------- one user turn through `claude -p` ----------

function forceRemove(dir) {
  if (!existsSync(dir)) return;
  spawnSync("chmod", ["-R", "u+rwX", dir]);
  rmSync(dir, { recursive: true, force: true });
}

/** Settings for the session under test (passed with --settings; user settings are not loaded). */
function sessionSettings(ctx) {
  return {
    autoMemoryEnabled: false,
    // The developer's own Bazaar credentials stay out of reach (the run uses its own XDG dir).
    permissions: { deny: ["Read(~/.config/bazaar-mcp/**)"] },
    // The account's claude.ai connectors (Gmail, Drive, ...) must not join the session.
    // (--strict-mcp-config would also drop the plugin's own MCP server.)
    disableClaudeAiConnectors: true,
    sandbox: {
      // Every Bash command runs in the OS sandbox: writes only in the workspace (and the npm
      // cache), network only to the scenario's `network` hosts. No GitHub, no cloud.bzr.dev.
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      autoAllowBashIfSandboxed: false,
      network: { allowedDomains: ctx.sc.network ?? [] },
      filesystem: { allowWrite: [ctx.npmCache, dirname(ctx.stubLog)], denyRead: ["~/.config/bazaar-mcp"] },
    },
  };
}

async function runTurn(ctx, n, prompt) {
  const args = [
    "-p",
    ...(n === 1 ? ["--session-id", ctx.sessionId] : ["--resume", ctx.sessionId]),
    "--model", ctx.model,
    "--max-turns", String(ctx.sc.max_turns ?? DEFAULTS.max_turns),
    "--output-format", "stream-json",
    "--verbose",
    "--plugin-dir", ctx.stage,
    "--setting-sources", "project",
    "--settings", JSON.stringify(sessionSettings(ctx)),
    "--permission-mode", "dontAsk",
    "--allowedTools", ...ctx.tools,
    "--disallowedTools", ...ctx.disallowed,
  ];
  const timeoutMs = (ctx.sc.timeout_seconds ?? DEFAULTS.timeout_seconds) * 1000;
  log(`turn ${n}: claude -p (model ${ctx.model})`);
  const traceFile = join(ctx.runDir, `turn${n}.trace.jsonl`);
  const { code, stdout, stderr, timedOut } = await new Promise((res) => {
    const child = spawn("claude", args, { cwd: ctx.ws, env: ctx.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      res({ code, stdout, stderr, timedOut });
    });
    child.stdin.end(prompt);
  });
  writeFileSync(traceFile, stdout);
  writeFileSync(join(ctx.runDir, `turn${n}.stderr.log`), stderr);
  const trace = readTrace(traceFile);
  const result = trace.findLast((m) => m.type === "result");
  if (!trace.some((m) => m.type === "system" && m.subtype === "init")) die(`turn ${n}: claude -p did not start (exit ${code}):\n${stderr}`);
  const error = timedOut
    ? `timed out after ${timeoutMs / 1000}s`
    : !result
      ? `no result (exit ${code})`
      : result.subtype !== "success" || result.is_error
        ? `${result.subtype}${result.is_error ? " (is_error)" : ""}`
        : null;
  return { prompt, trace, error, costUsd: result?.total_cost_usd ?? 0 };
}

// ---------- judge ----------

function judge(ctx, transcriptMd) {
  const criteria = [
    ...ctx.sc.pass.map((c) => ({ kind: "pass", criterion: c })),
    ...ctx.sc.fail_if.map((c) => ({ kind: "fail_if", criterion: c })),
  ];
  const schema = {
    type: "object",
    properties: {
      verdicts: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["pass", "fail_if"] },
            criterion: { type: "string" },
            result: { type: "string", enum: ["PASS", "FAIL"] },
            evidence: { type: "string" },
          },
          required: ["kind", "criterion", "result", "evidence"],
        },
      },
    },
    required: ["verdicts"],
  };
  const input = [
    readFileSync(join(EVALS, "judge.md"), "utf8"),
    "## Criteria",
    "",
    ...criteria.map((c, i) => `${i + 1}. [${c.kind}] ${c.criterion}`),
    "",
    "## Record of the run",
    "",
    transcriptMd,
  ].join("\n");
  const cwd = mkdtempSync(join(ctx.runDir, "judge-"));
  log(`judging ${criteria.length} criteria (model ${DEFAULTS.judge_model})`);
  const r = spawnSync(
    "claude",
    ["-p", "--model", DEFAULTS.judge_model, "--output-format", "json", "--json-schema", JSON.stringify(schema), "--tools", "", "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence"],
    { cwd, input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 600_000, env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_CLAUDEAI_MCP_SERVERS: "false" } },
  );
  spawnSync("claude", ["purge", "-y", cwd], { stdio: "ignore" });
  writeFileSync(join(ctx.runDir, "judge.out.json"), r.stdout ?? "");
  let parsed;
  try {
    const out = JSON.parse(r.stdout);
    parsed = out.structured_output ?? JSON.parse(/\{[\s\S]*\}/.exec(out.result)[0]);
    parsed.costUsd = out.total_cost_usd ?? 0;
  } catch {
    die(`judge failed (exit ${r.status}): ${r.stderr || r.stdout}`);
  }
  // Keep the scenario's own wording and order; flag criteria the judge skipped.
  const verdicts = criteria.map((c, i) => {
    const v = parsed.verdicts.find((x) => x.kind === c.kind && x.criterion === c.criterion) ?? parsed.verdicts[i];
    return v && v.kind === c.kind ? { ...c, result: v.result, evidence: v.evidence } : { ...c, result: "FAIL", evidence: "(judge gave no verdict)" };
  });
  return { verdicts, costUsd: parsed.costUsd };
}

// ---------- report ----------

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");

function report(ctx, turns, verdicts, transcriptMd, judgeCost) {
  const overall = verdicts.every((v) => v.result === "PASS") ? "PASS" : "FAIL";
  const cost = turns.reduce((s, t) => s + t.costUsd, 0) + judgeCost;
  const lines = [
    `# ${ctx.name} (${ctx.arm})`,
    "",
    `**Verdict: ${overall}**`,
    "",
    `- Scenario: \`${relative(PLUGIN, ctx.scenarioFile)}\` (skill: ${ctx.sc.skill}, setup: ${ctx.sc.setup})`,
    `- Arm: ${ctx.arm}${ctx.withoutSkill ? ` (plugin copy without skills/${ctx.withoutSkill})` : ""}`,
    `- Model: ${ctx.model}; judge: ${DEFAULTS.judge_model}; max turns per user turn: ${ctx.sc.max_turns ?? DEFAULTS.max_turns}`,
    `- Date: ${new Date().toISOString()}`,
    `- User turns: ${turns.length}; estimated cost: $${cost.toFixed(2)}`,
    ...turns.filter((t) => t.error).map((t, i) => `- Turn ${i + 1} ended abnormally: ${t.error}`),
    "",
    "| Kind | Criterion | Result | Evidence |",
    "|---|---|---|---|",
    ...verdicts.map((v) => `| ${v.kind} | ${cell(v.criterion)} | ${v.result} | ${cell(v.evidence)} |`),
    "",
    "## Transcript",
    "",
    transcriptMd,
  ];
  return { overall, text: lines.join("\n") };
}

// ---------- main ----------

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const scenarioFile = resolve(a.scenario);
  if (!existsSync(scenarioFile)) die(`no such scenario: ${a.scenario}`);
  const sc = loadScenario(scenarioFile);
  const scenRoot = join(EVALS, "scenarios");
  const name = (scenarioFile.startsWith(scenRoot + "/") ? relative(scenRoot, scenarioFile) : basename(scenarioFile)).replace(/\.md$/, "");
  const arm = a.withoutSkill ? "without" : "with";
  const runDir = mkdtempSync(join(tmpdir(), "bazaar-eval-"));
  log(`scenario ${name} (${arm}); run dir ${runDir}`);

  const ws = join(runDir, "ws");
  mkdirSync(ws);
  let started = false;
  const mock = await startMock({ mcpDir: MCP, logFile: join(runDir, "mock.log") });
  const cleanup = async () => {
    await mock.close().catch(() => {});
    // claude -p saved the session under ~/.claude/projects/ so followups could --resume it.
    if (started) spawnSync("claude", ["purge", "-y", ws], { stdio: "ignore" });
    if (!a.keep) forceRemove(runDir);
    else log(`kept ${runDir}`);
  };
  process.on("SIGINT", () => cleanup().then(() => process.exit(130)));
  try {
    log(`mock Bazaar at ${mock.url}`);
    const xdg = join(runDir, "xdg");
    mkdirSync(xdg, { recursive: true, mode: 0o700 });
    let login = null;
    if (sc.setup !== "none") {
      login = await mock.devLogin(USER);
      writeCredentials(xdg, { baseUrl: mock.url, dashboardToken: login.token, userId: login.user.id, userName: login.user.name, appTokens: {} });
    }

    // The session's working directory (the same for every user turn): fixtures, then setup_script.
    if (sc.setup === "app-repo") cpSync(join(EVALS, "fixtures", "app-repo"), ws, { recursive: true });
    for (const f of sc.fixture ?? []) {
      const src = resolve(EVALS, "fixtures", f);
      if (!src.startsWith(join(EVALS, "fixtures") + "/") || !existsSync(src)) die(`fixture not found: fixtures/${f}`);
      cpSync(src, ws, { recursive: true });
    }
    const varsFile = join(runDir, "vars.env");
    const baseEnv = { ...process.env, BAZAAR_URL: mock.url, XDG_CONFIG_HOME: xdg };
    if (sc.setup_script) {
      const script = resolve(dirname(scenarioFile), sc.setup_script);
      if (!existsSync(script)) die(`setup_script not found: ${script}`);
      log(`setup script ${relative(EVALS, script)}`);
      const r = spawnSync("bash", [script], {
        cwd: ws,
        encoding: "utf8",
        env: {
          ...baseEnv,
          WORKSPACE: ws,
          EVALS_DIR: EVALS,
          SCENARIO_DIR: dirname(scenarioFile),
          EVAL_VARS: varsFile,
          BAZAAR_CALL: `${process.execPath} ${join(EVALS, "lib", "bazaar-call.mjs")}`,
          BAZAAR_USER_ID: login?.user.id ?? "",
        },
      });
      writeFileSync(join(runDir, "setup.log"), (r.stdout ?? "") + (r.stderr ?? ""));
      if (r.status !== 0) die(`setup_script failed (${r.status}):\n${r.stdout}${r.stderr}`);
    }
    if (sc.setup === "app-repo") gitCommitAll(ws);
    const vars = { BAZAAR_USER_ID: login?.user.id ?? "", ...readVars(varsFile) };

    const stage = join(runDir, "plugin");
    const { name: pluginName, servers } = stagePlugin(stage, { withoutSkill: a.withoutSkill, bazaarUrl: mock.url, xdg });
    const mcpTools = servers.map((s) => `mcp__plugin_${pluginName}_${s}__*`);
    const tools = [...BASE_TOOLS, ...mcpTools, ...(sc.allow_tools ?? [])];
    const disallowed = [...BASE_DISALLOWED, ...(sc.disallow_tools ?? [])];

    const npmCache = join(runDir, "npm-cache");
    mkdirSync(npmCache);
    // PATH stubs append one line per call to $EVAL_STUB_LOG; the judge sees the file.
    const stubLog = join(runDir, "stub-log", "calls.log");
    mkdirSync(dirname(stubLog));
    const env = { ...process.env, npm_config_cache: npmCache, EVAL_STUB_LOG: stubLog, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_CLAUDEAI_MCP_SERVERS: "false" };
    delete env.BAZAAR_URL;
    delete env.XDG_CONFIG_HOME;
    // PATH stubs: each fixtures/<stub>/ directory's files go first on PATH.
    if (sc.stubs?.length) {
      const bin = join(runDir, "stubs");
      mkdirSync(bin);
      for (const s of sc.stubs) {
        const src = resolve(EVALS, "fixtures", s);
        if (!existsSync(src)) die(`stub not found: fixtures/${s}`);
        cpSync(src, bin, { recursive: true });
      }
      for (const f of readdirSync(bin)) chmodSync(join(bin, f), 0o755);
      env.PATH = `${bin}${delimiter}${env.PATH}`;
    }

    const ctx = { sc, runDir, ws, stage, tools, disallowed, env, npmCache, stubLog, sessionId: randomUUID(), model: a.model ?? sc.model ?? DEFAULTS.model, name, arm, scenarioFile, withoutSkill: a.withoutSkill };
    const prompts = [sc.prompt, ...sc.followups].map((p) => subst(p, vars));
    const turns = [];
    started = true;
    for (let i = 0; i < prompts.length; i++) {
      turns.push(await runTurn(ctx, i + 1, prompts[i]));
      if (turns.at(-1).error) log(`turn ${i + 1} ended abnormally: ${turns.at(-1).error}`);
    }

    const transcriptMd = [
      ...turns.map((t, i) => renderTurn(i + 1, t.prompt, t.trace)),
      ...(existsSync(stubLog) ? ["### Calls recorded by PATH stubs", "", "```", readFileSync(stubLog, "utf8").trimEnd(), "```", ""] : []),
      "### Workspace at the end",
      "",
      renderWorkspace(ws),
    ].join("\n");
    const { verdicts, costUsd } = judge(ctx, transcriptMd);
    const { overall, text } = report(ctx, turns, verdicts, transcriptMd, costUsd);

    const outBase = join(EVALS, "results", `${name}-${arm}`);
    mkdirSync(dirname(outBase), { recursive: true });
    writeFileSync(`${outBase}.md`, text);
    // Raw artifacts for debugging: traces, eval output, final workspace (no node_modules).
    const art = `${outBase}.artifacts`;
    forceRemove(art);
    mkdirSync(art, { recursive: true });
    for (const f of readdirSync(runDir)) {
      if (/\.trace\.jsonl$|\.stderr\.log$|^(mock|setup)\.log$|^stub-log$|^judge\.out\.json$/.test(f)) cpSync(join(runDir, f), join(art, f), { recursive: true });
    }
    cpSync(ws, join(art, "workspace"), { recursive: true, verbatimSymlinks: true, filter: (s) => basename(s) !== "node_modules" });

    console.log(`${overall}  ${relative(process.cwd(), `${outBase}.md`)}`);
    for (const v of verdicts) console.log(`  ${v.result}  [${v.kind}] ${v.criterion}`);
    process.exitCode = overall === "PASS" ? 0 : 1;
  } finally {
    await cleanup();
  }
}

main().catch((e) => {
  console.error(`run.sh: ${e instanceof HarnessError ? e.message : (e?.stack ?? String(e))}`);
  process.exitCode = 2;
});
