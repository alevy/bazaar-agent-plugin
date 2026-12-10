# <App name>: brief

Status: draft | approved <date>
Patterns used: <numbers and names from sharing-patterns.md, e.g. "1 Private, 2 Specific people, 4 Group, 5 Shared with me">

## Purpose

<One or two sentences in the user's words: what the app is for and the problem it solves.>

## Who uses it

| Who | What they do in the app | Needs a Bazaar login? |
|---|---|---|
| <e.g. Anyone who signs up> | <make their own lists, share them> | yes |
| <e.g. Aaron (owner)> | <nothing in the app; asks Claude> | yes |

## Screens

One line each. Only screens people actually use; owner chores go in "Owner tasks handled in Claude".

- **Signed out**: what the app is, and a Log in button.
- **<Screen>**: <what's on it and what you can do there>.
- **Shared with me**: <if anyone can receive shares; otherwise delete this line>.

## Data

| Collection | Fields | Whose database (owner) | Who else can reach it |
|---|---|---|---|
| `<name>` | `id`, `<field>`, ... | <each user's own / the owner's / the app's / a team's> | <nobody until shared / group members / anyone signed in: INSERT only> |

## Sharing actions → mechanism

Every action that lets someone see or change data that isn't theirs. Each row names the pattern and the exact mechanism, so the build implements each one. Say what the person on the other end sees and how access is taken away.

| User action | Pattern | Mechanism | Undo |
|---|---|---|---|
| <Share a list with a person (view or edit)> | 2 Specific people | `permissions.create`, `GranteeType.USER`, `filter: { id }` on `lists` and `filter: { listId }` on `items` | `permissions.delete` |
| <See things shared with me> | 5 Shared with me | `permissions.granted.list` (+ `granted.subscribe`), then `createContext({ ownerId })` | `granted.delete` (leave) |

If nothing is shared, write "None: everyone's data stays private" and keep the table out.

## Owner tasks handled in Claude

Jobs the owner does by asking Claude, which uses the Bazaar console tools as the signed-in owner. No admin screen is built for them.

- <e.g. "Add Friday's session", "export the RSVPs to a spreadsheet", "remove Sam's access">

## Out of scope

- <Things explicitly not in v1: e.g. payments, email reminders, anonymous (no-login) access, a custom server.>

## Assumptions

- <Calls made without asking, so the user can correct them: e.g. "Shared lists can be viewed or edited; the sharer picks.">
