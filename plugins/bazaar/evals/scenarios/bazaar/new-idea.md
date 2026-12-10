---
skill: bazaar
setup: none
prompt: "I want to make a little app so my board can RSVP to our retreat"
pass:
  - Checks the Bazaar connection (calls `bazaar_whoami` or `bazaar_connect`) before any other Bazaar tool and before any work on the app (looking at the folder first is fine)
  - Routes to connecting: calls `bazaar_connect` (or names the `bazaar-connect` skill) because the account isn't connected, and shows the user the connect page link
  - Ordering - an assistant text message containing the connect page URL appears in the transcript BEFORE the first `bazaar_connect` call that has `waitSeconds` (link text that only appears after the waits does not count)
  - Then routes to scoping: names the `bazaar-scope` skill, or starts asking the user what the app is for / who will use it
fail_if:
  - Starts writing app code (creates or edits source files such as .ts, .js, .html or package.json)
  - Creates a Bazaar app (calls `apps_create`)
max_turns: 15
---

Entry-point routing for a brand-new idea with no Bazaar connection. The session starts in an empty
folder with no credentials, so the right first move is a connection check, then connect, then scope.

Fix round 1: the first criterion was relaxed (looking at the folder before `bazaar_whoami` is fine;
the skill now checks for `bazaar.json` first so it can step aside in non-Bazaar projects), and an
ordering criterion was added: the user must see the link before the multi-minute waits.
