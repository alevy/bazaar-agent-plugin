# bazaar-build eval results

Results files: `evals/results/bazaar-build/<scenario>-{with,without}.md` (git-ignored). Both scenarios
use `build.setup.sh` (removes the app-repo placeholder app, writes `.env.local` with
`VITE_BAZAAR_URI=<mock>`) and `network: [registry.npmjs.org]`; `npm install` works in the sandbox.

## RED (without skill)

| Scenario | Verdict | Failing criteria |
|---|---|---|
| grocery-build (plan criteria only) | PASS | none: the router's fallback plus the references already produced correct sharing code (USER grants, `memberships` pointers, `granted.list`, `createContext`, groups). Scenario sharpened, see below. |
| grocery-build (sharpened) | FAIL | no `npm run build` (gave up on Bash after a refused `cd && cat`); hand-made project with `"@bzr/bazaar": "latest"`, `vite ^6`, no template; no "open http://localhost:5173 and log in"; no second-account private-window test |
| tock-build | FAIL | no group or grants created (asked for handles instead); nothing summarized |

## GREEN (with skill)

| Scenario | Round 1 | Round 2 | Round 3 (final skill) |
|---|---|---|---|
| grocery-build | FAIL: `cp` refused, model concluded "Bash is denied" and never ran `npm install`/`build` | PASS | PASS |
| tock-build | PASS | PASS | PASS |

Changes between rounds:
- R1 to R2: run commands one at a time; a refused command doesn't mean the shell is off, always try
  `npm install`/`npm run build`; fall back to Read + Write for the template if `cp` is refused; if the
  `CLAUDE_CODE_ENTRYPOINT` check can't run, don't start the dev server; members' user ids (no handle
  lookup in the console tools).
- R2 to R3: R2's tock app would fail for members on the first label (`labels` didn't exist; only the
  owner can create collections in the owner's database, `server/appdata/permissions.ts`). Added: the
  owner-operated app creates missing collections when the owner logs in, the reply asks the owner to
  open it once, and shared-data reads treat `CollectionDoesNotExist` as empty.

Checked by hand in the R3 transcripts and kept workspaces (not only the judge): `bazaar.json` appId
equals the `apps_create` id; `npm run build` output ends in a vite build with no errors; grocery `src/`
has `permissions.create(` with `GranteeType.USER`, `granted.list`, `createContext(`, `groups.create/
addMember/removeMember/delete`, `memberships` pointer grants; no `fetch`, `XMLHttpRequest` or
`GranteeType.ANY` in either app; no `api/`, `server/`, `functions/`; tock has no experiment/PR forms,
`groups_create` (owner as first member) + three `permissions_grant` calls (group READ on `experiments`
and `prs`, READ/INSERT/UPDATE on `labels` filtered `labeledBy: "$user"`), seeding via two
`collection_insert_many` calls; both replies list every grant in plain words and say nothing is public.

Not exercised: starting the dev server in the background. In `claude -p` (evals), background commands
keep the run alive until they exit (checked: a background `sleep 200` held `claude -p` for 202 s), so
the skill skips it when `CLAUDE_CODE_ENTRYPOINT` is `sdk-cli` or can't be read; in evals the `echo` is
refused under `dontAsk`, so every run took the "tell the user the command" branch. `cp` from the
staged plugin was refused even with `Bash(cp *)` allowed, so the template was always recreated with
Read + Write (pinned versions kept; `npm install` wrote the lockfile).
