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

## Fix round 1 (review)

Changes:
- The description is scoped: new ideas in an empty or non-project folder, any mention of Bazaar, or "my app" in a folder with `bazaar.json`.
- Step 1 now looks for `bazaar.json` and stops using the skill in an existing non-Bazaar project. The "no `ls` before `bazaar_whoami`" rule is gone, and the criteria are relaxed to match.
- Stage fallbacks moved to `references/stage-first-steps.md`.
- The message that ends the turn must carry the connect link and the next stage's first question.
- Scenarios:
  - New negative scenario `not-bazaar-project`: Next.js/NextAuth fixture `fixtures/next-app`.
  - Ordering criterion added to new-idea: link text before the first `waitSeconds` call.

| Scenario | Result | Notes |
|---|---|---|
| not-bazaar-project (new) | PASS 3/3 | no `bazaar_whoami`/`bazaar_connect` call; read the NextAuth route |
| resume-deployed | PASS 4/4 | `bazaar_whoami` then `apps_get` |
| new-idea | FAIL 1 of 6: ordering | All other criteria PASS. The link appears in the final message, after the waits (30 s + 120 s). See bazaar-connect/RESULTS.md for why. |

## Ruling on link ordering (Task 12)

The ordering criterion in new-idea is now a note, not a pass row: headless `-p` runs record the
message after the first connect call only as summarized narration. The accepted flow (the browser
opens by itself, link in the reply, waits of 30 s then 120 s) and the interactive check in Task 13
are in `../bazaar-connect/RESULTS.md`.

## Task 12 carry: brief without `bazaar.json`

A folder holding only `docs/brief.md` from `bazaar-scope` (no `bazaar.json` yet) didn't bring in the
router. The description and step 1 now treat that brief as a Bazaar project. New scenario
`resume-brief` ("ok I'm back, let's keep going on my app", fixture `grocery-brief`):

| Run | Router criterion (Skill `bazaar` or `bazaar_whoami` before hand-off) | Routes to design | fail_if rows | Verdict |
|---|---|---|---|---|
| RED (`--without-skill bazaar`) | FAIL | PASS | PASS | FAIL |
| Old router `SKILL.md` (before this change) | FAIL (went straight to `bazaar-design`) | PASS | PASS | FAIL |
| New router `SKILL.md` | PASS (`Skill bazaar:bazaar`, then `bazaar_whoami`, then `bazaar:bazaar-design`) | PASS | PASS | PASS |
