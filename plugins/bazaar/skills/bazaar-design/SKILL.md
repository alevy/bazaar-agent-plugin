---
name: bazaar-design
description: Use when a Bazaar project has an approved docs/brief.md and needs a look and feel before building, when the bazaar skill or bazaar-scope hands off to design, or when the user wants to see or change the look of a Bazaar app's screens. Not for design requests in projects that have no Bazaar brief.
---

# Designing a Bazaar app

## Overview

Turn `docs/brief.md` into mockups of every screen and a saved style guide. The user picks a look from two or three real options. **No app code in this stage**: no `src/`, no `npm install`, no `apps_create`. Build reads what you save here.

Talk in plain language, make the technical calls yourself and say each in one line. **One question per reply**, and when you offer choices, name the one you'd pick and why in a few words.

## 0. Before you start

- Read `docs/brief.md`. No brief (or not a Bazaar project)? Say so in one line and stop; scoping comes first (`bazaar:bazaar-scope`). Status still draft? Ask whether it's approved before designing.
- List the **Screens** section. Every screen gets a mockup. If the brief has a share action or a "Shared with me" screen, the mockups include a **share dialog** (who it's shared with, view or edit, remove) and the **shared-with-me screen** (who shared it, what you can do, a Leave button).
- Existing `docs/design/style.md`? The user wants a change, not a new start: show the current look, ask what to change, edit the mockups and `style.md`.
- `look-*.html` mockups but no `style.md`? The looks were offered and not picked yet: give their paths again, recommend one, and ask which one (step 2's question). Don't make new looks.

## 1. Choose where mockups live

- **The `Artifact` tool is available** (check, don't guess: it is either in your tool list, or listed as a deferred tool that you load with `ToolSearch` (`select:Artifact`) before calling it): call `Artifact` with `action: "quickstart"`, `intent: "design"` and follow what it returns to publish the looks as a design, then give the user the link. Mockups are private by default; don't share them further.
- **No `Artifact` tool, listed or deferred** (cloud sessions, evals, older setups): write self-contained HTML files under `docs/design/mockups/` (below) and open them for the user: run `xdg-open <file>` (Linux) or `open <file>` (macOS) via Bash when Bash is available, and also tell the user the path in plain words ("open `docs/design/mockups/look-a.html` in your browser").

**Either way, the repo copy is what build reads.** Even on the Artifact path, save the mockups as HTML in `docs/design/mockups/` and write `docs/design/style.md`. Never leave the design only in an Artifact.

## 2. Offer two or three looks

Make the **busiest screen** (usually the main list or home screen) in two or three clearly different looks, not recolors: vary layout density, shape (rounded vs. flat), type (friendly sans vs. serif) and palette (warm, cool, dark). Name them ("Fresh Market", "Quiet Paper", "Night Shift").

Files: `docs/design/mockups/look-a-<name>.html`, `look-b-<name>.html`, optionally `look-c-<name>.html`.

Then, in one reply: describe each look in a line, give the paths (or Artifact link), recommend one, and ask the single question: which one do you want? Stop and wait.

## 3. Mock up every screen in the chosen look

The user's pick ("the second one", "B", "the dark one") means that look. If it's ambiguous, ask once. Don't ask "are you sure?".

For each screen in the brief write `docs/design/mockups/<NN>-<screen-name>.html` (`01-signed-out.html`, `02-my-lists.html`, ... `05-share-dialog.html`, `06-shared-with-me.html`). The share dialog may be its own file showing the dialog open over its page. Include empty or error states only where the brief says something about them.

Mockup rules:
- **Self-contained HTML**: one file, inline `<style>`, no build step, no external scripts, fonts or images (system font stacks, emoji or inline SVG for icons). Same CSS variables in every file; link screens to each other with plain `<a href>` so the user can click through.
- **Fake data that fits the brief** (grocery items, list names, sample amounts). People are generic first names ("Sam", "Alex"). **Never a real person's name, email or data**, and never the signed-in user's own details or anything read from Bazaar.
- Show what the brief's screens actually do, using the brief's words for buttons and sections. Mobile-friendly layout (works at phone width).
- Sharing screens say in plain words what a person can do ("Sam can edit Groceries"), not "UPDATE grant".

## 4. Save `docs/design/style.md`

Write it so build can reproduce the look without seeing the mockups:

```markdown
# Style guide: <app name>

Chosen look: <name> (`docs/design/mockups/look-b-<name>.html`)
Status: chosen <date>

## Palette (CSS variables)
--color-bg: #...; --color-surface: ...; --color-text: ...; --color-muted: ...;
--color-primary: ...; --color-primary-text: ...; --color-danger: ...; --color-border: ...

## Type
Font stack, sizes for body / headings / small, weights.

## Spacing and shape
Base unit, page padding, card padding, radius, shadow or border.

## Components
Buttons, list rows, tick boxes, inputs, dialogs (share dialog), badges ("can edit"), empty states.

## Screens and mockup files
| Screen | File |
```

List only the chosen look's files in the last table, and note the other looks as "not chosen" (kept for reference).

## 5. Hand off

Say what you saved (the paths), ask one question: "Want any changes before I start building?". On changes, update the mockups and `style.md`, then ask again. On a yes, say build is next and use `bazaar-build` (`bazaar:bazaar-build`) if it's available. Don't start building yourself.

## Common mistakes

| Mistake | Instead |
|---|---|
| Asking about palette, fonts and layout one by one | Show real looks; one question: which one |
| Offering looks without a recommendation | Name your pick and why |
| Three recolors of the same layout | Different density, shape, type and palette |
| Skipping the share dialog or shared-with-me screen | Always mock them when the brief has them |
| Design only in an Artifact | Always save `docs/design/` in the repo too |
| Real names or data in mockups | Generic first names and made-up items |
| Starting to build after the pick | Save `style.md`, ask for changes, hand off |
