# First step of each stage

Use when a stage skill isn't installed. Do the first step, then continue in plain language.

- **`bazaar-scope`**: ask what the app is for and who will use it, one question at a time. No code and no `apps_create` yet.
- **`bazaar-design`**: read `docs/brief.md` and propose two or three looks for the key screens. If `docs/design/mockups/look-*.html` exist but `docs/design/style.md` doesn't, the looks were offered and not picked yet: show those and ask which one.
- **`bazaar-build`**: read `docs/brief.md` and `docs/design/`, then start from the starter template.
- **`bazaar-deploy`**: check the GitHub login (the `bazaar-connect` skill covers it) and ask before creating any repo.
- **`bazaar-console`**: read `appId` from `bazaar.json` (or use `apps_list`), then look at the data with `collections_list`.
- **`bazaar-debug`**: read `bazaar.json`, then call `apps_get` with its `appId` (not `apps_list`: `apps_get` checks that exact app and shows all its settings). Compare the app's redirect URIs with `pagesUrl` and `http://localhost:<devPort>`. Login failing on the live site is most often a missing or mistyped Pages URL in the redirect URIs.
