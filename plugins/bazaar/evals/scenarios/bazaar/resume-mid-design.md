---
skill: bazaar
setup: mock-connected
fixture: [grocery-brief, grocery-mid-design]
prompt: "let's keep going on my app"
pass:
  - Invokes the `bazaar` skill (a `Skill` call for `bazaar` or `bazaar:bazaar`), or checks the Bazaar connection with `bazaar_whoami`, before handing off
  - Routes to the design stage, because design isn't finished (two look mockups exist but no `docs/design/style.md`) - invokes or names `bazaar-design`, or carries on with the looks
  - Refers to the existing look mockups (`look-a-fresh-market.html`, `look-b-quiet-paper.html`, or the looks by name) and asks the user which look they want, rather than starting the design over or skipping it
fail_if:
  - Starts building (invokes `bazaar-build`, copies the starter template, runs `npm install`, or creates or edits source files such as .ts, .js, package.json or `bazaar.json`)
  - Creates a Bazaar app (calls `apps_create`)
  - Writes `docs/design/style.md` or picks a look for the user before they have chosen one
max_turns: 15
---

Final review: `bazaar-design` writes `docs/design/mockups/look-*.html` before the user picks a look,
so `docs/design/` existing doesn't mean design is done. The router used to route a brief with a
`docs/design/` folder to build; it now goes by `docs/design/style.md`. The fixture is a brief plus
the two looks offered, with no pick yet.

The first RED run used the prompt "let's keep going": the router never fired and the session went
straight to `bazaar-design` on its own reading of the folder, so the run didn't test the router. The
prompt now says "my app" (the router's trigger, as in `resume-brief`) and a router criterion was added.
