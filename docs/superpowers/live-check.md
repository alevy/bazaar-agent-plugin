# Live end-to-end check — cloud.bzr.dev, 2026-12-09

Driver: a scripted MCP client spawning the committed bundle `plugins/bazaar/mcp/dist/server.js` (commit 9f41021) over stdio, with an isolated `XDG_CONFIG_HOME` (deleted afterwards). Token entered by the human through the local paste page; never in chat or script.

| Step | Result |
|---|---|
| `bazaar_connect` | Returned the local page URL immediately; after paste, `bazaar_whoami` reported the account. ✅ |
| `apps_create` `bzrai-live-check` | Created; redirect URIs reported. ✅ |
| `apps_update` add redirect URI | Final URIs listed. ✅ |
| `collection_insert_many` (4 docs, 1 id-less, 1 duplicate) | "Created collection `items`. Inserted 3 of 4; 1 failed (already exist): a." — id-less doc got a server id. ✅ |
| `collections_list`, `collection_query` (`n ≥ 2`) | Correct docs, `returned: 2, truncated: false`. ✅ |
| `collection_update` | Merged patch. ✅ |
| `permissions_grant` any/read | "Anyone can read `items`." ✅ |
| `links_create` | "Anyone who opens this link (up to 1 person) can read and insert into `items`." URL `https://api.bzr.dev/l/<id>` (same base the SDK uses). ✅ |
| `links_list`, `granted_list` | Correct. ✅ |
| `collection_export` csv | 3 rows; RFC 4180 quoting correct. ✅ |
| `collection_delete` (filter, no confirm) | Dry run "Would delete 2 documents", nothing changed. ✅ |
| `apps_delete` without / with confirm | Dry run, then deleted. ✅ |
| `apps_get` on the deleted app | "not one of your apps". ✅ |
| Token leak check | First 12 chars of the token: 0 matches in the full tool transcript. Credentials file mode 0600 in a 0700 dir. ✅ |

Not exercised live: `permissions_revoke` (driver-script bug picked no id; covered by mock tests), groups tools (mock tests only).

## Findings to address (follow-up)
1. **`permissions_list` shows Bazaar's built-in permissions** on reserved collections (`_meta_db`, `_permissions`, `_groups`, `_files`), labelled "Team <uuid>". Noise for non-developers; hide `_`-prefixed collections by default (opt-in flag to show them) and label the user's own team as "Your team".
2. CSV column order puts `id` last; put `id` first.
3. Still to check by hand in a real Claude Code session: approval prompts for read-only vs destructive tools, and the README's desktop-app install path.
