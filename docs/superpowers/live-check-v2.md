# Live check — Bazaar skills v2 (plugin 0.3.0)

Date: 2026-12-10. Run by the author in a fresh empty folder with
`claude --plugin-dir plugins/bazaar`, using a multi-user app idea.

Result: **pass** — the author reported "all good".

Checked:
1. Flows and wireframes come before any looks.
2. Test people at their own addresses (`<name>.localhost:<port>`) stay logged in separately.
3. Claude walks through a flow as two people.
4. Going live creates the real app on cloud.bzr.dev and logging in works.

The four minor items parked at the final review were fixed afterwards (commit 60e5829):
the mock log can't be redirected through a link, a second session refuses to reset another live
session's test copy, the debug skill's share-recreation wording, and the remote-session offer
(eval now 3/3).
