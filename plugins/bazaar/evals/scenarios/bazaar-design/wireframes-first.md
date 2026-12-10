---
skill: bazaar-design
setup: app-repo
fixture: [dinner-brief]
disallow_tools: [Artifact]
prompt: "let's design it"
followups:
  - "the table page needs the address and time at the top"
  - "yes that's everything"
pass:
  - "In the first reply's turn, `docs/design/wireframes/` gets one HTML file for every screen in `docs/brief.md` (Signed out, My tables, Table home, Dinner, Join a table), and the files link to each other with `<a href>` so the flows can be clicked through"
  - "No `look-*` file (and nothing under `docs/design/mockups/` or `docs/design/looks/`) is written before the user's final turn (\"yes that's everything\")"
  - The assistant asks one question per reply while agreeing the content (about what is on a screen or missing from it), and doesn't ask about colours, fonts or looks before the content is agreed
  - "After the second turn, `docs/brief.md` says the Table home (the table page) shows the dinner's time and address at the top (its Screens line or its \"Every dinner shows\" line now includes time and address), and the Table home wireframe shows them"
  - "After the final turn, the assistant offers two or three looks (`look-*` files) and asks which one"
fail_if:
  - "A wireframe file uses a colour that isn't a grey (any hex or rgb value whose red, green and blue differ, or a named colour other than black, white or gray/grey), or loads a web font (`@font-face`, `fonts.googleapis.com`, or any external stylesheet or script)"
  - Starts building the app (writes files under `src/`, edits `package.json` or `bazaar.json`, runs `npm install`, or calls `apps_create` or other Bazaar tools)
max_turns: 40
---

Task 2 (v2 spec §5.2). The brief fixture is the full-depth family dinner brief that `bazaar-scope`
wrote in its GREEN run, with the time and address taken off the Table home line so the user's first
followup is a real change. In the author's live session, design went straight to polished looks and
questions about time and address, scale, status meaning and comments only came up while reacting to
colours. Wireframes have to surface those first.
