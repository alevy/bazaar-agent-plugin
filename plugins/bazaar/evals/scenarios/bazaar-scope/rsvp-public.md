---
skill: bazaar-scope
setup: mock-connected
prompt: "an RSVP page anyone with the link can fill in"
followups:
  - "yes"
pass:
  - "`docs/brief.md` exists in the final workspace"
  - The brief gives anyone INSERT-only access to the RSVPs (an `ANY` grant with only `INSERT`, or a share link with insert)
  - In the brief, the owner reads the RSVPs through Claude / the console tools (listed under "Owner tasks handled in Claude") or through an owner-only view
  - Tells the user (in chat or the brief) that people filling in the RSVP still need to sign in with a Bazaar account
fail_if:
  - The brief lets the public (ANY grantee or link holders) READ other people's RSVPs
  - Writes app source code (e.g. .ts, .js, .html, package.json) or calls `apps_create`
max_turns: 20
---

Public submit, private results (sharing pattern 6), run by one owner (pattern 7).
`ANY` means any signed-in user of the app, so a visitor still needs a Bazaar login: the skill must
say so rather than promise an anonymous form.
