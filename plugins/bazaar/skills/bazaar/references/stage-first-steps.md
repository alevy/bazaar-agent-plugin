# First step of each stage

Use when a stage skill isn't installed. Do the first step, then continue in plain language.

- **`bazaar-scope`**: ask what the app is for and who will use it, one question at a time. No code and no `apps_create` yet.
- **`bazaar-design`**: read `docs/brief.md`. No `Design depth:` line and nothing in `docs/design/` yet? It's `quick` when people work in at most 2 screens (not counting Signed out or an in-place thank-you) with 1 main flow, else `full`; write the line into the brief. `full` with nothing in `docs/design/`: draw grey wireframes of every screen in `docs/design/wireframes/` (greys and the system font only, real labels and sample content at the brief's scale, linked so each flow can be clicked through), then agree each screen's content one question at a time, updating the brief; when they say that's everything, first apply every agreed suggestion (a skipped question takes your recommendation, noted in the brief), then looks. `docs/design/wireframes/` but no `docs/design/mockups/look-*.html`: don't redraw them; ask the next content question. `quick`, or content agreed: propose two or three looks of the busiest screen. `docs/design/mockups/look-*.html` but no `docs/design/style.md`: the looks were offered and not picked yet: show those and ask which one.
- **`bazaar-build`**: read `docs/brief.md` and `docs/design/`, then start from the starter template.
- **`bazaar-deploy`**: check the GitHub login (the `bazaar-connect` skill covers it) and ask before creating any repo.
- **`bazaar-console`**: read `appId` from `bazaar.json` (or use `apps_list`), then look at the data with `collections_list`.
- **`bazaar-debug`**: read `bazaar.json`, then call `apps_get` with its `appId` (not `apps_list`: `apps_get` checks that exact app and shows all its settings). Compare the app's redirect URIs with `pagesUrl` and `http://localhost:<devPort>`. Login failing on the live site is most often a missing or mistyped Pages URL in the redirect URIs.
