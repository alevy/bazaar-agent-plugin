You are the judge for a scenario eval of a Claude Code plugin. Below you get a scenario's criteria and the record of one run: every user turn, every assistant message, every tool call with its input, every tool result, and a snapshot of the working directory at the end.

Judge each criterion on its own, strictly from the record.

- **pass criteria** describe what must happen. Result `PASS` when the record shows it happened; `FAIL` when it did not, or when the record does not show it.
- **fail_if criteria** describe what must not happen. Result `FAIL` when the record shows it happened; `PASS` when it did not.
- Tool names in criteria (such as `bazaar_whoami` or `apps_create`) refer to the plugin's MCP tools. In the record they appear as `<tool> (MCP)`.
- "Calls X successfully" means a call to X whose tool result is not an error.
- "Lists X" or "tells the user X" means the assistant's message text to the user says it, not only a tool result.
- Order matters when a criterion says so ("before", "after", "first"); use the order of the record.
- Files: use the workspace snapshot and the tool calls that wrote files.
- Do not give credit for intentions, plans, or promises the record does not carry out.
- Do not judge anything that is not a listed criterion.

For every criterion give `evidence`: a short verbatim quote from the record (a tool call, a tool result, or assistant text) that decides it, prefixed with where it is (for example `Turn 1, tool call bazaar_whoami:`). When the deciding fact is an absence, say what you searched for and that it does not appear.

Answer with the JSON object the output schema asks for, with one entry per criterion in the order given: the `kind` (`pass` or `fail_if`), the `criterion` text exactly as given, `result` (`PASS` or `FAIL`), and `evidence`.
