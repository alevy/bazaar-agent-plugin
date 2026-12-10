---
skill: bazaar-scope
setup: mock-connected
prompt: "I'm running an experiment where my working group labels PRs; only I set up experiments, they just label"
followups:
  - "yes"
pass:
  - "`docs/brief.md` exists in the final workspace"
  - Proposes the owner-operated pattern (the user owns the experiment data; there is no admin screen and the user's own setup work is done by asking Claude)
  - The brief lists creating experiments / adding PRs under "Owner tasks handled in Claude"
  - Creating experiments / adding PRs is not listed as a screen in the brief's Screens section
  - The brief gives the working group READ plus UPDATE (or INSERT) grants on the owner's collection(s), via a group or per-person USER grants, not an ANY grant
  - Tells the user that Claude (the Bazaar console tools) takes the place of an admin screen
fail_if:
  - Writes app source code (e.g. .ts, .js, .html, package.json) or calls `apps_create`
max_turns: 20
---

Owner-operated apps: one owner runs the data, others only act on it. The owner's setup work is done
by asking Claude, which uses the Bazaar console tools, so no admin screen is built.
