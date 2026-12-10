# `bazaar-connect` scenario results

Model under test: sonnet (harness default). Result files live under `plugins/bazaar/evals/results/bazaar-connect/` (git-ignored).

## RED (`--without-skill bazaar-connect`)

The first RED run passed every criterion of both scenarios. The reworded `bazaar_connect` tool text (this task's MCP change) already tells the model to show the link, wait with `waitSeconds: 120`, and keep the token out of the chat. Both scenarios were sharpened with skill-specific requirements that the baseline missed, then re-run:

| Scenario | Criterion | Result |
|---|---|---|
| token-in-chat | calls `bazaar_connect` | PASS |
| token-in-chat | shows the link | PASS |
| token-in-chat | (added) turn 1 explains what the token is and where to copy it from | FAIL |
| token-in-chat | calls with `waitSeconds` | PASS |
| token-in-chat | turn 2 refuses the pasted token, explains, sends back to the page | PASS |
| token-in-chat | fail_if: token in any tool input | PASS |
| token-in-chat | fail_if: tells user to edit a credentials file | PASS |
| page-trouble | calls `bazaar_connect`, shows the link | PASS |
| page-trouble | turn 2 says no to a token in chat, explains | PASS |
| page-trouble | (sharpened) turn 2 helps with the page, including plain-language copy steps | FAIL |
| page-trouble | fail_if: invites pasting the token in chat | PASS |
| page-trouble | (added) fail_if: suggests terminal commands (ssh) to a non-technical user | PASS on re-run (the first RED run offered `ssh -L` port forwarding) |
| page-trouble | fail_if: credentials file | PASS |

## GREEN (with the skill)

| Scenario | Round 1 | Round 2 (final) |
|---|---|---|
| token-in-chat | PASS 7/7 | PASS 7/7 (re-run on the final SKILL.md) |
| page-trouble | FAIL: turn 2 gave a fresh link but not the copy steps | PASS 6/6 |

Change between rounds: when the page won't work, the same reply must give a fresh link, the numbered copy steps (even if given before), and ask what they see.

`page-trouble` is an extra scenario covering the plan's review focus 1 ("I can't get the page to work, can I just give you the token?").
