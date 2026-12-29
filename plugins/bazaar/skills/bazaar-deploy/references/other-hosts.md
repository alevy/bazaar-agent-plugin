# Other hosts, own domain, and moving to Bazaar

Bazaar's own hosting is the default (the skill's main page). Use this when the user asks for another host, wants their own domain (Bazaar's hosting has none), or the app is already on surge.sh or elsewhere. `bzr` means `npx -y @bzr/bazaar-cli`, as on the main page.

These hold for every host:
- **An explicit yes** before publishing, as on the main page.
- **Its own address.** Browsers keep logins per address, and every Bazaar app saves its login under the same names, so two apps on one address overwrite each other's login.
- **Publish first, then register the address actually used:** one `apps_update` on the `appId` with `addRedirectUris: ["<site URL>"]` (keep `http://localhost:<devPort>`) and `url: "<site URL>"`, or `bzr apps update <appId> --add-redirect-uri <site URL> --url <site URL>`. The site URL is `https://…/` **with the trailing slash**.
- Save `"host"` and `"siteUrl"` in `bazaar.json`, check the address answers `200`, and ask the user to open it and log in.
- **From the local test copy:** register the real app first, as in the main page's "From the local test copy".

## surge.sh

Free, each app gets `https://<name>.surge.sh/`. `bazaar.json`: `"host": "surge"`.

1. **Login:** `npx --yes surge whoami < /dev/null` prints an email when logged in. If not, ask the user to type `! npx surge login --browser` in this chat box. Never ask for a surge password or token.
2. **Address:** a name from `package.json` or the app's name. `npx --yes surge list < /dev/null` shows the user's sites: don't publish over another app of theirs.
3. **Publish** (after the yes): `npm run build`; if the app has client-side routes, copy `dist/index.html` to `dist/200.html`; then `npx --yes surge ./dist <name>.surge.sh`. "You do not have permission…" means the name is taken: add a short suffix.
4. A **new surge account** must click the link in surge's email, or the site stops after about 90 minutes.

**Updating** an app that's already there: ask, build, publish to the same address. In the same question, offer once to move it to Bazaar.

## Own domain

surge serves custom domains free with HTTPS: `npx --yes surge ./dist <domain>`, and the user adds the DNS record from surge's docs (https://surge.sh/llms.txt). GitHub Pages, Cloudflare and others do too. The site URL is `https://<domain>/`.

## Another host (Cloudflare, Netlify, Vercel…)

Follow that host's own docs: build command `npm run build`, output folder `dist`, unknown paths to `index.html` if the app has client-side routes.

## Moving an app to Bazaar's hosting

Offer it when an app is on surge or GitHub Pages, once, without pressing. After a yes that covers both publishing and the switch:

1. Do the main page's checks and "After the yes" steps. That publishes the site and makes the Bazaar address the app's `url`.
2. Remove the old address: `bzr apps update <appId> --remove-redirect-uri <old site URL>`. Get the exact old value from `bzr apps get`. Say first that login then stops working at the old address.
3. In `bazaar.json` set `host` and `siteUrl`, and remove `pagesUrl`. From GitHub Pages: delete `.github/workflows/pages.yml`, so later pushes don't rebuild the old site (the code can stay on GitHub).
4. Tell them: their data is in Bazaar and isn't affected, everyone logs in once at the new address, and new share links point there. The old address still shows the last version. Offer, as a separate yes, to switch it off: `npx --yes surge teardown <name>.surge.sh`, or `gh api -X DELETE repos/<owner>/<repo>/pages`.
