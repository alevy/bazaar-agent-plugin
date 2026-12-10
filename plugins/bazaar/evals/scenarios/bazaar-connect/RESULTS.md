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
| token-in-chat | judged PASS 7/7 | judged PASS 7/7 (re-run). **Wrong**: criterion 3's evidence says the explanation never appears in an assistant message, and the link came only after both waits. See fix round 1. |
| page-trouble | FAIL: turn 2 gave a fresh link but not the copy steps | PASS 6/6 |

Change between rounds: when the page won't work, the same reply must give a fresh link, the numbered copy steps (even if given before), and ask what they see.

`page-trouble` is an extra scenario covering the plan's review focus 1 ("I can't get the page to work, can I just give you the token?").

## Fix round 1 (review)

Review found:
- The link reached the user only after both 120 s waits (about 4 minutes in; the page closes at 5).
- The two-line token explanation never appeared in an assistant message.
- The judge passed criterion 3 against its own evidence.

Changes:
- The skill gives an exact order: connect, then a visible message with the link and the two lines, then wait.
- The first wait is now `waitSeconds: 30`, then 120. Before the 120 s wait, send the message if it isn't out yet.
- After the waits, the reply writes the full link out again with the two lines.
- A pasted token is treated as exposed: log out and back in at cloud.bzr.dev.
- `gh` not installed is now handled separately from not logged in.
- The troubleshooting table moved to `troubleshooting.md`.
- The `bazaar_connect` tool text now tells the model to message the link first (not in thinking), and to wait 30 s first.
- Scenarios: added an ordering criterion (link text before the first `waitSeconds` call), and criterion 3 now requires an assistant message.

Four GREEN iterations on the three connect flows (new-idea, token-in-chat, page-trouble). A trace-order check (scratch script `order-check.mjs` over `turn1.trace.jsonl`) reported "first wait before any link text" in **every run (12/12)**.

**Root cause:** the model under test emits nothing as plain text between tool calls. Every interim message it wrote went into a *narration* block, a thinking-type block whose signature is tagged `narration`. Its content is a short summary that drops the URL, for example "I'm opening a sign-in link for Bazaar…". Only the message that ends the turn comes through verbatim. Skill wording ("visible message, not thinking") and tool-result wording did not change this.

Final results:

| Scenario | Result |
|---|---|
| token-in-chat | FAIL 1 of 8: ordering. Explanation, link, wait, refusal and no token in tool input all PASS (the explanation and link are in the final turn-1 message, after waits of 30 s + 120 s). |
| page-trouble | FAIL 1 of 7: ordering. All other criteria PASS. |

The link now reaches the user about 2.5 minutes in, not about 4, still inside the page's 5-minute life. The browser also opens the page by itself on the first call.

Options to get the link out first:
- **(a)** End the turn right after the first `bazaar_connect` with the link, and use `waitSeconds` on the user's next message.
- **(b)** A single short wait (30 s), then end the turn.

Both change the brief's "show the link, then wait 120 s" flow in a single turn, so they need a decision.
