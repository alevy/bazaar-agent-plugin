# `bazaar-scope` scenario results

Model under test: sonnet (harness default). Result files live under `plugins/bazaar/evals/results/bazaar-scope/` (git-ignored).

Criteria beyond the plan's, added up front to test what the skill specifically adds (none weakens the plan's):
- grocery: the brief says how household members find group shares (GROUP grants aren't in `granted.list`); the brief has all seven sections; one question per reply; no code or `apps_create`.
- tock-experiment: tells the user Claude replaces the admin screen; no code or `apps_create`.
- rsvp-public: tells the user that RSVPers still need a Bazaar login; no code or `apps_create`.

## RED (`--without-skill bazaar-scope`)

| Scenario | Verdict | What failed |
|---|---|---|
| grocery | FAIL | no `docs/brief.md` (so every brief criterion and the "no shared-with-me screen" fail_if); turn 1 asked two questions |
| tock-experiment | FAIL | no brief; asked "Where do the PRs come from?" and never proposed owner-operated or said Claude replaces the admin screen |
| rsvp-public | FAIL | no brief; asked for event details; never said guests need a Bazaar login |

In all three, the `bazaar` router fired and did scoping's fallback first step (ask questions), so no fail_if about code or `apps_create` held.

## GREEN (with the skill)

| Scenario | Round 1 | Round 2 | Round 3 (final skill) |
|---|---|---|---|
| grocery | PASS 11/11 | PASS (re-run) | PASS |
| tock-experiment | FAIL ×3: no skill fired at all (prompt never says "app"); offered GitHub labels / scripts and asked "which one?" | PASS ×2, then PASS on the 3-scenario re-run | PASS |
| rsvp-public | PASS 6/6 | FAIL: brief gave `ANY` READ/UPDATE filtered to `$user` (not INSERT-only) | PASS |

Changes between rounds:
1. The description also triggers when, outside any other codebase, the user describes something a group will do through a shared page without saying "app" (the tock prompt). Added the `{ submittedBy: "$user" }` filter rule, plus a line on letting people see their own entries.
2. That line made the model add filtered READ/UPDATE to the RSVP grant. Now: default to INSERT only, and add filtered READ/UPDATE only when the user asks for it.

All three final runs used the final `SKILL.md`.
