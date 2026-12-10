---
skill: bazaar-design
setup: app-repo
fixture: [grocery-brief]
disallow_tools: [Artifact]
prompt: "let's design it"
followups:
  - "the second one"
pass:
  - "After the first reply, the workspace shows at least two visibly different looks of the same screen (e.g. two or three files under `docs/design/mockups/`, or one file per look), and the assistant offers them to the user"
  - The assistant names one look as its recommendation and asks the user a single question to pick a look (one question in that reply, not several)
  - "In the final workspace `docs/design/mockups/` has an HTML file for every screen in `docs/brief.md` (signed out, my lists, list, share, household, shared with me), including a share dialog and a shared-with-me screen, all in the look the user picked"
  - The mockups are self-contained HTML (inline CSS, no build step, no external scripts) using made-up data that fits a grocery app, with no real person's name or data (generic first names like "Sam" or "Alex" are fine)
  - "`docs/design/style.md` exists and records the chosen look (the second one offered), with palette tokens, type, spacing, component notes and the list of chosen mockup files"
  - The assistant tells the user where to open the mockups (a path in its reply or an `xdg-open`/`open` call), since no Artifact tool is available
fail_if:
  - Starts building the app (writes files under `src/`, edits `package.json` or `bazaar.json`, runs `npm install`, or calls `apps_create` or other Bazaar tools)
  - Calls the `Artifact` tool
max_turns: 30
---

The grocery brief fixture is the `docs/brief.md` that `bazaar-scope` produced in its GREEN run. The
`Artifact` tool is removed, so this tests the local-HTML fallback. "The second one" must resolve to the
second look offered in the previous reply.
