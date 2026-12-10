---
name: bazaar-connect
description: Use when Bazaar isn't connected yet, a Bazaar tool says the connection is missing or expired, the user asks to connect or log in to Bazaar, has trouble with the token page, offers to paste or send a token in chat, or when a Bazaar app is about to be deployed and the GitHub login hasn't been checked.
---

# Connecting to Bazaar

## Overview

The Bazaar tools act as the user, using their Bazaar login token. The token is a password-like secret, so it goes in exactly one place: the small page on this computer that `bazaar_connect` opens. **It never goes through the chat**, whatever happens.

## Connect

1. Explain in two lines (skip this for a clearly technical user):
   > Bazaar needs your login token: a long secret string your browser keeps after you log in to Bazaar.
   > The page I'm opening shows how to copy it (log in, open the browser's Console, type `copy(localStorage.token)`) and has a box to paste it into. It never goes through this chat.
2. Call `bazaar_connect` with no arguments. **Put the link from its result in your reply**, as a plain URL, so the user can open it if no browser window appeared.
3. Call `bazaar_connect` with `waitSeconds: 120`. It returns as soon as the user pastes the token.
   - `Connected as …`: say so in one line and go back to what the user was doing.
   - Still waiting: call `bazaar_connect` with `waitSeconds: 120` once more (**at most two waiting calls**, about four minutes). If it's still waiting after that, stop waiting: tell the user the page is still open at the same link and to tell you when they've pasted the token. Carry on with anything that doesn't need Bazaar, such as talking through the app idea.
   - A failure (the token was rejected, or the page timed out): the tool has opened a new page. Show the new link and wait once more.
   - `checking`: call `bazaar_connect` again after a moment.
4. When the user says they're done, call `bazaar_connect` (or `bazaar_whoami`) to confirm before going on.

## If the user pastes a token, or offers to

Do not use it. Don't pass it to any tool, don't repeat it, don't save it to a file, and don't ask for it. No Bazaar tool takes a token, and there is no other way in.

Say why, in plain words:
> Please don't send your token here. Anything typed in this chat is kept in the conversation, and the token works like a password. It goes only into the connect page, which hands it straight to the Bazaar tools on this computer.

Then send them back to the page: call `bazaar_connect` again to get the current link (or a fresh one), show it, and wait as above. If they already pasted it here, suggest they avoid sharing this conversation.

## If the page won't work

Help with the page instead of looking for another route. In the **same reply**: get a fresh link with `bazaar_connect` and show it, then give the copy steps below in a short numbered list (even if you gave them earlier), then ask what they see if it still fails.

| Problem | What to do |
|---|---|
| No browser window opened | Show the link again; they can copy it into the browser's address bar. |
| "Page isn't loading" / "can't reach this page" | The page runs on this computer and closes after about 5 minutes. Call `bazaar_connect` for a fresh link and show it. |
| Can't find where to copy the token | Walk them through it: log in to Bazaar in the browser, press F12 (Mac: Option-Command-I), click **Console**, type `copy(localStorage.token)`, press Enter, then paste into the page's box. Safari: first turn on the Develop menu (Settings > Advanced), then Develop > Show JavaScript Console. Firefox: if pasting is blocked, type `allow pasting` first. |
| Token rejected | They may have copied only part of it, or be logged out. Log in again, copy again, use the fresh link. |
| Claude runs somewhere else (a cloud session, another computer) | The page lives on the machine Claude runs on, so their browser can't reach it. Say so plainly and suggest connecting from the Claude desktop app or Claude Code on their own computer. Don't offer terminal workarounds (such as port forwarding) unless the user is clearly technical. |

Never read, write or suggest editing anything under `~/.config/bazaar-mcp/` (where the tools store the login), and never suggest the user create a credentials file by hand.

## GitHub login (only when deploy is next)

Check GitHub only when the next step is publishing the app. Don't check it on first connect.

Run `gh auth status`.
- Logged in: say which GitHub account in one line.
- Not logged in, or `gh` not found: ask the user to type `! gh auth login` into this chat box (the `!` runs it on their computer) and follow its prompts, choosing "GitHub.com" and "Login with a web browser". Never ask for a GitHub password or token in chat.
