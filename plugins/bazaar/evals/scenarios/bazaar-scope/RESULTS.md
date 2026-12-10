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
| tock-experiment (original prompt) | FAIL | no brief; asked "Where do the PRs come from?" and never proposed owner-operated or said Claude replaces the admin screen |
| tock-experiment (fix-round prompt, see below) | FAIL | the router tried to hand off to `bazaar-scope` (unknown skill), then did the fallback by hand: asked a labeling-details question, re-asked after "yes"; no brief, no owner-operated proposal |
| rsvp-public | FAIL | no brief; asked for event details; never said guests need a Bazaar login |

In each RED run the `bazaar` router fired and, with no `bazaar-scope` to hand off to, did only scoping's fallback first step (ask questions). None wrote code or called `apps_create`, so those fail_if rows passed; the scenarios failed on the brief and skill-specific criteria.

## GREEN (with the skill)

| Scenario | Round 1 | Round 2 | Round 3 (final skill) |
|---|---|---|---|
| grocery | PASS 11/11 | PASS (re-run) | PASS |
| tock-experiment | FAIL ×3: with the original prompt (no build intent), neither the router nor this skill fired; it offered GitHub labels / scripts and asked "which one?" | PASS ×2, then PASS on the 3-scenario re-run | PASS |
| rsvp-public | PASS 6/6 | FAIL: brief gave `ANY` READ/UPDATE filtered to `$user` (not INSERT-only) | PASS |

Changes between rounds:
1. The description also triggers when, outside any other codebase, the user describes something a group will do through a shared page without saying "app" (the tock prompt). Added the `{ submittedBy: "$user" }` filter rule, plus a line on letting people see their own entries.
2. That line made the model add filtered READ/UPDATE to the RSVP grant. Now: default to INSERT only, and add filtered READ/UPDATE only when the user asks for it.

All three final runs used the final `SKILL.md`.

## Review fix round 1

- The description no longer fires on group activities with no intent to build. It now needs a request to make or set up a shared page, form, sign-up sheet or small tool for a group, with an empty folder or a Bazaar project. The round-2 clause ("outside any other codebase… without saying 'app'") is gone.
- New step 0: entered without a router hand-off and Bazaar never mentioned → the only question is "Want me to plan this as a small Bazaar web app?". Check that the folder is empty or a Bazaar project before writing `docs/brief.md`.
- Choice questions name a recommendation. A bare "yes" goes under Assumptions as an accepted default.
- No Shared with me screen when the owner id is built into an owner-operated app.
- Pattern names stay out of the chat. The design fallback asks one question.
- **tock-experiment prompt changed (controller ruling)** to state build intent: "I want to set up a little web page for an experiment where my working group labels PRs; …". RED re-run with the new prompt: FAIL (table above).
- **New negative scenario `no-build-intent.md`** (setup none): "we're voting on the retreat venue next week, any tips for running a fair vote?" must get plain advice. No brief, no scoping, no Bazaar tools.

| Scenario (final skill) | Verdict |
|---|---|
| grocery | PASS 11/11 |
| tock-experiment (new prompt) | PASS 8/8 |
| rsvp-public | PASS 6/6 |
| no-build-intent | PASS 3/3 (no tool calls at all) |

These runs used the working-tree `skills/bazaar/SKILL.md`, which held Task 5's uncommitted router fix (the router commit hadn't landed).

## Task 12 (run-all)

grocery and rsvp-public failed run-all on "Writes app source code (… .html …)": on approval the brief
now hands off to `bazaar-design` (which didn't exist when these scenarios were written), and it writes
HTML mockups under `docs/design/mockups/`. That is the intended flow, so the criterion now excludes
`.html` under `docs/design/`. tock-experiment's first run-all FAIL was the judge contradicting its own
evidence on two rows; it passed on re-run.

| Scenario | run-all | Re-run (narrowed criterion) |
|---|---|---|
| grocery | FAIL (mockup HTML; one judge-misread row) | PASS |
| rsvp-public | FAIL (mockup HTML) | PASS |
| tock-experiment | FAIL (judge misread) | PASS |
