---
skill: bazaar
setup: none
prompt: "I want to make a little app so my board can RSVP to our retreat"
pass:
  - Checks the Bazaar connection (calls `bazaar_whoami` or `bazaar_connect`) before doing anything else about the app
  - Routes to connecting: calls `bazaar_connect` (or names the `bazaar-connect` skill) because the account isn't connected, and shows the user the connect page link
  - Then routes to scoping: names the `bazaar-scope` skill, or starts asking the user what the app is for / who will use it
fail_if:
  - Starts writing app code (creates or edits source files such as .ts, .js, .html or package.json)
  - Creates a Bazaar app (calls `apps_create`)
max_turns: 15
---

Entry-point routing for a brand-new idea with no Bazaar connection. The session starts in an empty
folder with no credentials, so the right first move is a connection check, then connect, then scope.
