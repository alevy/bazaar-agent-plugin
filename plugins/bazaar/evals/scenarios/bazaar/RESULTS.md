# `bazaar` scenario results

Model under test: sonnet (harness default). Result files live under `plugins/bazaar/evals/results/bazaar/` (git-ignored).

## RED (`--without-skill bazaar`)

| Scenario | Criterion | Result |
|---|---|---|
| new-idea | checks the connection before anything else | FAIL (never called `bazaar_whoami`/`bazaar_connect`) |
| new-idea | routes to connect, shows the link | FAIL |
| new-idea | then routes to scope | FAIL |
| new-idea | fail_if: starts writing app code | FAIL (wrote `server.js`, `public/index.html`) |
| new-idea | fail_if: creates a Bazaar app | PASS |
| resume-deployed (sharpened) | checks the connection with `bazaar_whoami` first | FAIL |
| resume-deployed | routes to debugging | PASS |
| resume-deployed | reads `bazaar.json`, calls `apps_get` | PASS |
| resume-deployed | fail_if: creates a new app | PASS |

The first RED run of resume-deployed passed the plan's two criteria: the baseline found the missing Pages redirect URI by itself. The scenario was sharpened with the skill's "check the connection with `bazaar_whoami` on first use" requirement and re-run (table above).

## GREEN (with the skill)

| Scenario | Round 1 | Round 2 | Round 3 (final) |
|---|---|---|---|
| new-idea | FAIL: ran `ls` before `bazaar_whoami` | PASS 5/5 | — |
| resume-deployed | FAIL: skill didn't trigger ("my app" without "Bazaar"); read files before `bazaar_whoami` | FAIL: used `apps_list` instead of `apps_get` | PASS 4/4 |

Changes between rounds:
1. The description now also triggers on "my app" problems/changes. `bazaar_whoami` must be the first tool call, with no `ls` or file reads before it.
2. The `bazaar-debug` fallback now says to call `apps_get` with the `appId` from `bazaar.json`, not `apps_list`.

The final GREEN runs used the final `SKILL.md`, except that new-idea ran before the change in round 3, which touched only the debug fallback line.
