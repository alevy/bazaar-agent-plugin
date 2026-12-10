# bazaar-design eval results

Results files: `evals/results/bazaar-design/<scenario>-{with,without}.md` (git-ignored).

| Scenario | RED (without skill) | GREEN (with skill) |
|---|---|---|
| grocery-mockups | FAIL: looks offered as text only; wrote `docs/design/design.md`, no mockups, no `style.md`, no paths to open | PASS: 3 looks as files, recommendation plus one question, 6 screen mockups (incl. share dialog and shared-with-me) in look 2, `style.md` with tokens and file table |
| not-bazaar-design | PASS (palette answer, no Bazaar) | PASS (no skill, no tool calls) |

not-bazaar-design is a negative check on the description, so it passes in both arms by design. GREEN passed on the first run, no refactor rounds. The Artifact path can't be exercised (the tool is removed in evals); only the fallback is tested.
