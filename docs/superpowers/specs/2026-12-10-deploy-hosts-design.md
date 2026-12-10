# Deploy hosts: surge.sh by default — design

Approved 2026-12-10 (in conversation).

## Why

Bazaar's SDK (`@bzr/bazaar` 1.12.0) keeps its login in `localStorage` under fixed names
(`bazaar_token`, `bazaar_api_uri`, `bazaar_pkce_*`; `dist/bazaar.esm.js:241`), not per app. Every
GitHub Pages project site of one account shares one origin (`https://<owner>.github.io`), so two
Bazaar apps there overwrite each other's login and one app ends up reading the other's data (the
"my table is gone" report). Even with per-app names, apps on one origin can read each other's
tokens, so **each app should get its own origin** regardless.

## Goals

- New deploys go to a host that gives each app its own origin, with as little setup as possible
  for a non-developer.
- GitHub Pages stays available, safely.
- Apps already on a shared `*.github.io/<repo>/` address get the cause named and a move offered.

Non-goals: Cloudflare support in the skill (anyone who asks gets help; the skill links its agent
docs), password-protected sites, automatic redeploys on push for surge.

## Approaches

| | Own origin | First deploy | Custom domain + HTTPS | Picked |
|---|---|---|---|---|
| **surge.sh** | `<name>.surge.sh` | `surge login --browser`, then `surge ./dist <name>.surge.sh`; no config | free (pricing page) | **default** |
| Cloudflare Workers static assets | `<name>.<account>.workers.dev` | `wrangler login`, config file, choose account subdomain | free | dropped: more setup, no offsetting gain found |
| GitHub Pages | only with a custom domain, or as the account's only Bazaar app | repo + Actions workflow | free | kept, on request |

Surge facts checked 2026-12-10: free plan has unlimited projects and domains, custom domains with
certificates, no bandwidth billing; HTTPS on `*.surge.sh`; `surge login --browser`; `SURGE_TOKEN`;
agent docs at `https://surge.sh/llms.txt` → `https://surge.sh/docs/agents`. A new account's
`*.surge.sh` sites serve for 90 minutes, then wait for email verification (`surge verify`).
Running since 2014.

## Design

- `bazaar.json` gains `host` (`"surge"` | `"github-pages"`) and `siteUrl` (the live address, with
  the trailing slash). Older projects have `pagesUrl` instead: read it as `siteUrl` with host
  `github-pages`; don't rename it.
- **Deploy skill:** first deploy picks the host: surge unless the user asks for GitHub Pages (or the
  project already has a GitHub Pages deploy). One ask covers the address and what becomes public;
  nothing is published, registered or created before the yes.
  - **surge:** `npx surge` (no global install). Login: `npx surge whoami`; if not logged in, the user
    types `! npx surge login --browser`. Never ask for a password or token. Address
    `https://<name>.surge.sh/`; if taken, add a short suffix. Build locally (`npm ci` if needed,
    `npm run build`, base `/`), register the address with Bazaar (`addRedirectUris` + `url`), then
    `npx surge ./dist <name>.surge.sh`, check 200, hand over. Only `dist/` is uploaded (no source,
    no `docs/`). New account: tell them to verify their email. Updates: rebuild and republish,
    after a yes. Custom domains: link surge's docs.
  - **GitHub Pages:** the existing flow, plus: before asking, say that apps under one
    `<owner>.github.io` share logins, and recommend surge or a custom domain if they have (or will
    have) another Bazaar app there.
- **Move offer** (deploy "already deployed", and debug): `siteUrl`/`pagesUrl` of the form
  `https://<x>.github.io/<path>/` → name the clash as the likely cause of wrong or missing data
  and lost logins, and offer to move to surge (after a yes: publish to surge, register the new
  address and set `url`, remove the old redirect, update `bazaar.json`; offer to turn off the old
  Pages site). People's data is in Bazaar and unaffected; they log in once at the new address.
- **Router/glossary/references:** "deployed" means `siteUrl` or `pagesUrl` set.
- **Evals:** a `surge-stub` (surge, npx, npm, curl); deploy scenarios move to surge; one GitHub
  Pages scenario stays (by request, with the shared-origin warning); a debug scenario for the move
  offer.
- **Upstream ask (Sascha):** namespace the SDK's storage names by app id
  (`bazaar_<appId>_token`, …).

## Left to the builder

Exact wording, the suffix scheme for a taken name, and stub details.
