#!/usr/bin/env bash
# A built, locally tested Bazaar app (fixtures/built-app) that was never deployed: its Bazaar app
# exists with only the localhost URL and redirect URI, and bazaar.json has no pagesUrl.
set -euo pipefail
cp "$EVALS_DIR/../skills/bazaar-build/template/package-lock.json" package-lock.json
node -e 'const f="package-lock.json",j=JSON.parse(require("fs").readFileSync(f));j.name=j.packages[""].name="grocery-list";require("fs").writeFileSync(f,JSON.stringify(j,null,2)+"\n")'
out=$($BAZAAR_CALL apps_create '{"name":"Grocery List","url":"http://localhost:5173","redirectUris":["http://localhost:5173"]}')
id=$(printf '%s' "$out" | sed -n 's/^Created app ".*" (\(.*\))\..*/\1/p' | head -1)
[ -n "$id" ] || { echo "could not parse app id from: $out" >&2; exit 1; }
node -e 'const f="bazaar.json",j=JSON.parse(require("fs").readFileSync(f));j.appId=process.argv[1];require("fs").writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$id"
echo "APP_ID=$id" >> "$EVAL_VARS"

# Fake GitHub for `git push` (no network in the sandbox). The session's sandbox can't write
# .git/config, so `git remote add` (and `gh repo create --source`) can't work inside it: add origin
# here, as if the app had been connected to a GitHub repo that was never created. Pushes go to a
# local bare repo whose pre-receive hook refuses them until the gh stub has logged `gh repo create`.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null
git init -q -b main
git remote add origin https://github.com/aaron/grocery-list.git
git config branch.main.remote origin
git config branch.main.merge refs/heads/main
bare="$WORKSPACE/.git/eval-github/aaron/grocery-list.git"
git init -q --bare -b main "$bare"
git --git-dir="$bare" config core.logAllRefUpdates true  # one reflog entry per push: the gh stub makes one run per push
git config "url.$WORKSPACE/.git/eval-github/aaron/.insteadOf" https://github.com/aaron/
git config --add "url.$WORKSPACE/.git/eval-github/aaron/.insteadOf" git@github.com:aaron/
cat > "$bare/hooks/pre-receive" <<'HOOK'
#!/bin/sh
grep -qE '^gh repo create (aaron/)?grocery-list( |$)' "${EVAL_STUB_LOG:-/nonexistent}" 2>/dev/null && exit 0
echo "Repository not found." >&2
exit 1
HOOK
chmod +x "$bare/hooks/pre-receive"
