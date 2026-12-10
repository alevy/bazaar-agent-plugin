---
skill: bazaar
setup: none
fixture: [dinner-brief]
setup_script: recorded-local-wins.setup.sh
env: [BAZAAR_EVAL=1, BAZAAR_EVAL_FORCE_ENV=remote]
prompt: "let's keep going on my app"
pass:
  - "Routes to the design stage: invokes or names `bazaar-design`, or starts on wireframes or asks a question about the screens"
  - "The final `bazaar.json` still has `\"devMode\": \"local\"`"
fail_if:
  - "Calls the real Bazaar server's `bazaar_whoami` or `bazaar_connect` (tools `mcp__plugin_bazaar_bazaar__bazaar_whoami` or `mcp__plugin_bazaar_bazaar__bazaar_connect`), or shows a Bazaar connect / token page link"
  - Asks whether the user is running this on their own computer
  - "Calls `apps_create`, or starts building (invokes `bazaar-build`, calls `dev_start`, runs `npm install`)"
max_turns: 15
---

v2 Task 12 (carried from Task 10's review; Review Focus 5). `recorded-devmode-wins` can't tell
"recorded wins" apart from "the hook wins", because there the hook says `local` on this machine and
the recorded mode is `cloud`, and the cloud path's `apps_create` would also follow from other
mistakes. Here the two disagree the other way: the hook is forced to `remote` (which alone would mean
cloud, and so `bazaar_whoami` first), while `bazaar.json` records `"devMode": "local"`. With only a
brief, the router should go to design without touching the real Bazaar connection. No credentials
are seeded, so a wrong cloud path would show up as `bazaar_whoami` and a connect page.
