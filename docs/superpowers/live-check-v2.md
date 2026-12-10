# Live check — Bazaar skills v2 (plugin 0.3.0)

Date: 2026-12-10. Run by the author in a fresh empty folder with
`claude --plugin-dir plugins/bazaar`, using a multi-user app idea.

Result: **pass** — the author reported "all good".

Checked:
1. Flows and wireframes come before any looks.
2. Test people at their own addresses (`<name>.localhost:<port>`) stay logged in separately.
3. Claude walks through a flow as two people.
4. Going live creates the real app on cloud.bzr.dev and logging in works.

Known minor items still parked (not hit in the check):
- `mock.log` truncation follows a symlink.
- Two sessions on the same project reset each other's test data.
- Debug skill "recreate as those people" wording (add missing test people first; summarize grants).
- Router "remote session" switch offer passes 1/3 eval runs.
