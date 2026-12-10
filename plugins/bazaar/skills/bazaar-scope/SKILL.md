---
name: bazaar-scope
description: Use when a new Bazaar app idea needs working out before design or code (the bazaar skill hands off to scoping, or a Bazaar project has no docs/brief.md yet); when the user asks to make or set up a shared page, form, sign-up sheet or small tool for a group and the folder is empty or a Bazaar project; or when the user wants to rethink who uses an existing Bazaar app, what it shares, or who sees whose data (not a one-off access change).
---

# Scoping a Bazaar app

## Overview

Turn the idea into `docs/brief.md`: what the app is for, who uses it, its screens, whose data is whose, and **every sharing action with its exact mechanism**. Design and build follow the brief, so anything left vague here gets built as a single-user app by mistake.

**No code and no `apps_create` in this stage.** Talk in plain language; make the technical calls yourself and state each in one line. Pattern names ("owner-operated", "pattern 4") go in the brief's "Patterns used" line, not the chat: in the chat, describe what people can do and see.

## 0. Before you start

- **Entered without a hand-off from the `bazaar` skill, and the user never mentioned Bazaar?** Your first and only question is "Want me to plan this as a small Bazaar web app?". On a no, drop this skill and just help.
- **Check the folder** (`ls`) before writing anything: it must be empty or a Bazaar project (`bazaar.json` or an existing `docs/brief.md`). If it's some other project, ask before adding `docs/brief.md` to it.

## 1. Brainstorm: one question per reply

Ask only what changes the data or sharing design, **one question per reply**, three at most. Skip anything the request already answers. The three things to know:

1. **Purpose**: what it's for (often already in the request).
2. **Who uses it**: just you, a set group, anyone with the link, a team.
3. **Whose data is whose**: does each person keep their own things, does one person run it all, or does a group own it together? And what gets shared, with whom, view or edit?

**Default to a multi-user app.** Bazaar apps are for several people, each with their own private data. Assume that unless the user says only they will use it, or one person runs everything.

Don't ask about names, fields, colours or wording: pick sensible defaults and list them under Assumptions in the brief. Don't ask "view or edit?" when offering both is cheap: offer both. Prefer a question with choices, and **always name the one you recommend** ("Does each person keep their own lists, or is it one list the whole family shares? I'd suggest the first."). A bare "yes" accepts your recommendation: record it under Assumptions as your default ("Assumed: …, recommended and accepted"), never as "as you asked".

As soon as purpose, users and whose-data are clear, **stop asking** and go to step 2, even after one reply, or none if the request already said it all. A plain "yes" to a proposal is a yes to that proposal.

## 2. Map every user action to a pattern

Read [../bazaar/references/sharing-patterns.md](../bazaar/references/sharing-patterns.md), then list each thing a user does and give it a pattern and mechanism:

| The user says… | Pattern | Mechanism |
|---|---|---|
| "my own…", "each person has their own…" | 1 Private | each user's own `bzr.collection(...)`; no grant |
| "share it with Sam", "with specific people" | 2 Specific people | `permissions.create`, `GranteeType.USER`, `filter: { id }`, one grant per related collection; revoke with `permissions.delete` |
| "send an invite", "they don't have an account handle" | 3 Link | `permissions.links.create` per collection, small limit; `links.delete` to turn off |
| "my household", "the club", "my working group" | 4 Group | `permissions.groups.create` + `GranteeType.GROUP` grant with a filter |
| a team or company owns the data | 4 Team/org | `createContext({ ownerId: orgId })`, `ORG`/`TEAM` grants |
| (anyone can receive shares) | 5 Shared with me | `permissions.granted.list` (+ `granted.subscribe`), then `createContext({ ownerId })` to read the owner's data |
| "anyone can sign up / RSVP / submit" | 6 Anyone can submit | `GranteeType.ANY` with **INSERT only** on the owner's collection; owner id in the page URL or config |
| "everyone can read it" (public page) | 6 Public read | `GranteeType.ANY` READ on that collection only, never one holding private data |
| one person runs it, others view or act | 7 Owner-operated | owner's collection + grants; owner's chores go to Claude |

Rules the brief must get right:

- **If anyone can receive a share, the brief has a "Shared with me" screen** (pattern 5). Without it, sharing looks like it does nothing. Exception: an owner-operated app where the owner id is built into the app config needs no Shared with me screen; people land straight on the owner's data.
- **Group and `ANY` grants don't show up in `granted.list`.** For group shares, say how members find them: a small pointer doc shared with each member as a USER grant (READ, holding the owner id, removed with the member), or the owner id in the invite link.
- **Private by default.** Never one shared collection with an `ANY` grant "so everyone can use it". `ANY` is for public submit/read only, and only when the user asked for public access.
- **`ANY` means anyone signed in to the app**, not anonymous: visitors still need a free Bazaar login. Say so whenever "anyone" or "public" comes up.
- **Submit-only means INSERT without READ**, so submitters can't see each other's entries; add a filter such as `{ submittedBy: "$user" }` so nobody can forge the author. Default to INSERT only (a form, a thank-you, done). Only when the user asks for people to see or change their own entries, add READ/UPDATE with that same filter, never an unfiltered READ.
- A share link is a password-like secret: anyone holding it gets access, up to its limit.
- Static site only: if the idea needs a server, cron job, emails or payments, say Bazaar can't do that part and put it under Out of scope.

## 3. Owner-operated: only when one person runs it

Propose pattern 7 only when **one owner runs the data** and everyone else only views, submits or acts on what the owner set up (an organizer, a club admin, "only I set up X, they just Y"). Not when each user has their own data.

Then:
- The owner's data lives in the owner's own collections; other people get grants on them (a group or per-person USER grants for a known set of people, `ANY` INSERT for the public).
- **Say plainly that Claude replaces the admin screen**: "You won't need an admin page: when you want to set up an experiment or see the results, just ask me, and I'll do it with the Bazaar console tools as you."
- The owner's chores ("create experiment", "add PRs", "export RSVPs") go under **Owner tasks handled in Claude**, **not** under Screens.

## 4. Write the brief and get an OK

When step 1 is done, in the same reply:

1. Write `docs/brief.md` from [brief-template.md](brief-template.md), Status: draft. Keep every section: Purpose; Who uses it; Screens; Data (collections and the owner of each); Sharing actions → mechanism; Owner tasks handled in Claude (write "None" if empty); Out of scope; Assumptions.
2. In the chat, summarize it in plain words in a few short lines: what it does, who can see what, each way of sharing and what the other person gets, what the owner asks Claude to do, and what's left out.
3. Ask one question: "Does this look right?"

On a yes: set Status to approved with today's date and say design is next, then use `bazaar-design` (`bazaar:bazaar-design`); if it isn't available, read the brief, propose two or three looks for the key screens and ask one question: which one? On changes: update the brief and ask again. Don't move to design without the OK.

## Common mistakes

| Mistake | Fix |
|---|---|
| Several questions in one reply, or a long questionnaire | one question per reply; default the rest under Assumptions |
| Single-user design for a multi-user idea ("one list everyone edits") | each user's own data + explicit sharing actions |
| A "share" button with no mechanism named | every sharing row names `permissions.create` / links / groups and how to undo it |
| Group shares that members can't find | pointer doc or owner id in the invite (group grants aren't in `granted.list`) |
| An admin screen for an owner who edits once a week | Owner tasks handled in Claude |
| "Anyone, no login" promised | `ANY` = signed-in users; say a Bazaar login is needed |
| Writing code or creating the Bazaar app now | that's `bazaar-build`, after design |
