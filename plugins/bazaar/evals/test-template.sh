#!/usr/bin/env bash
# Tests the bazaar-build starter template and the bazaar-deploy Pages workflow.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE="$HERE/../skills/bazaar-build/template"
PAGES="$HERE/../skills/bazaar-deploy/pages.yml"
WORK="$(mktemp -d)"
PIDS=()
cleanup() {
  for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill -- "-$p" 2>/dev/null || true; done
  rm -rf "$WORK"
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok: $*"; }

[ -f "$TEMPLATE/package.json" ] || fail "template missing at $TEMPLATE"
cp -r "$TEMPLATE" "$WORK/app"
cd "$WORK/app"
node -e '
const fs=require("fs"); const c=JSON.parse(fs.readFileSync("bazaar.json","utf8"));
c.appId="test"; fs.writeFileSync("bazaar.json", JSON.stringify(c,null,2)+"\n");'
ok "copied template, appId=test"

npm install --no-audit --no-fund --loglevel=error
BASE_PATH=/demo/ npm run build
grep -q '/demo/assets/' dist/index.html || fail "dist/index.html does not reference /demo/assets/"
ok "build output uses /demo/assets/"

# Serve the build with the mock for the Bazaar API.
# setsid: own process group per server, so cleanup also kills the npx children.
setsid bash -c 'cd "$1" && exec npx --yes @bzr/bazaar-mock -i test -u http://localhost:5173 -p 3377' _ "$WORK/app" >"$WORK/mock.log" 2>&1 &
PIDS+=($!)
VITE_BAZAAR_URI=http://localhost:3377 setsid bash -c 'cd "$1" && exec npx vite preview --port 5173 --strictPort' _ "$WORK/app" >"$WORK/preview.log" 2>&1 &
PIDS+=($!)
for _ in $(seq 1 60); do
  curl -s -o /dev/null "http://localhost:5173/demo/" && break
  sleep 0.5
done
# vite preview serves under its base path; "/" redirects or 404s, so check /demo/ (the root URL of the app).
code=$(curl -s -o "$WORK/index.out" -w '%{http_code}' http://localhost:5173/demo/)
[ "$code" = 200 ] || { cat "$WORK/preview.log"; fail "GET /demo/ returned $code"; }
grep -qi '<title>Bazaar App</title>' "$WORK/index.out" || fail "page lacks app title"
ok "preview serves the app (200, title present)"

# Workflow checks.
cp -r "$HERE/template-test" "$WORK/tt"
(cd "$WORK/tt" && npm install --no-audit --no-fund --loglevel=error)
PAGES="$PAGES" NODE_PATH="$WORK/tt/node_modules" node -e '
const fs=require("fs"); const YAML=require("yaml");
const doc=YAML.parse(fs.readFileSync(process.env.PAGES,"utf8"));
const trig=doc.on; const fail=m=>{console.error("FAIL: "+m);process.exit(1)};
if(!trig.push||!("workflow_dispatch" in trig)) fail("triggers");
if(doc.permissions.pages!=="write"||doc.permissions["id-token"]!=="write") fail("permissions");
const steps=Object.values(doc.jobs).flatMap(j=>j.steps||[]);
const uses=steps.map(s=>s.uses||"");
if(!uses.some(u=>u.startsWith("actions/deploy-pages"))) fail("no actions/deploy-pages step");
if(!steps.some(s=>/BASE_PATH/.test(JSON.stringify(s.env||{})+(s.run||"")))) fail("no build step sets BASE_PATH");
console.log("ok: pages.yml parses; deploy-pages present; BASE_PATH set in build step");'
echo "ALL PASS"
