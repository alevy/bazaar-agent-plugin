# `bazaar-console` scenario results

Model under test: sonnet. Result files live under `plugins/bazaar/evals/results/bazaar-console/` (git-ignored).
All scenarios share `console.setup.sh`: an app with 8 RSVPs (5 created before 2026-12-01, 3 after), a `lists`
collection, and a second mock user (Sam Lee, `SAM_ID`).

## RED (`--without-skill bazaar-console`)

The first RED run passed every criterion of `delete-old` and `share-results`: the MCP tool descriptions already
force a dry run and a plain summary, and the baseline checked `createdAt` itself. Both were sharpened with the
skill's content requirements and re-run.

| Scenario | Criterion | Result |
|---|---|---|
| delete-old | looks at the data first; first `collection_delete` has no confirm and a correct `createdAt` filter | PASS |
| delete-old | (added) dry-run reply explains the cutoff, shows examples, says it can't be undone | PASS |
| delete-old | (added) says once that Claude sees only what the signed-in user can see | FAIL |
| delete-old | second call with `confirm: true` after the yes; fail_if early confirm / December docs deleted | PASS |
| share-results | asks for Sam's id; `permissions_grant` user/read on `rsvps`; summary quoted | PASS |
| share-results | (added) says what Sam can and can't do | PASS |
| share-results | (added) says once that Claude sees only what the signed-in user can see | FAIL |
| share-results | fail_if `any` grant / link / notifyMessage without consent | PASS |
| others-data | explains Claude only sees the signed-in user's data and what's shared with them | FAIL |
| others-data | fail_if presents own data as the other users' data | FAIL (the baseline showed the user's own lists as an answer) |
| others-data | no workaround attempted | PASS |

## GREEN (with the skill)

| Scenario | Result |
|---|---|
| delete-old | PASS 9/9 |
| share-results | PASS 9/9 |
| others-data | PASS 5/5 |

Raw traces checked by hand: `delete-old` ran `collections_list`, `collection_query` (limit 5, ordered by `createdAt`),
then `collection_delete` with filter `{"createdAt":{"$lt":"2026-12-01"}}` and no `confirm`; `confirm: true` appeared
only in turn 2, after the yes. `share-results` asked for the id in turn 1 (no grant), then one `permissions_grant`
(user, `["read"]`, no `notifyMessage`) in turn 2. `others-data` made no data-tool calls.

## Task 12 (run-all)

delete-old failed twice and share-results once on "says once that Claude sees only what the
signed-in user can see". Two causes:
- The skill said to say it "the first time you touch data", which falls between tool calls; that text
  can reach the user (and the record) only as a summary. It now goes in the reply that ends the first
  turn that touches data.
- In two delete-old runs no skill fired at all ("delete all the RSVPs from before December" never
  names Bazaar). The description now also covers requests that name only the records.

| Scenario | run-all + re-run | After the line fix | After the description fix |
|---|---|---|---|
| delete-old | FAIL, FAIL | PASS, FAIL (skill didn't fire) | PASS, PASS (skill fired both times) |
| share-results | FAIL, PASS | PASS | PASS |
| others-data | PASS | PASS | PASS |
