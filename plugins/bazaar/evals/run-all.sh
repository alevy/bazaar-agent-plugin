#!/usr/bin/env bash
# Runs every check for the bazaar plugin and prints a pass/fail table:
#   - every scenario under scenarios/ WITH all skills (GREEN), via run.sh
#     (a scenario with `expect_verdict: FAIL` passes when it fails as expected)
#   - test-template.sh (starter template + Pages workflow)
#   - check-references.mjs (SDK names in the reference files exist in the SDK source)
#   - the MCP server's unit tests (npm test in mcp/)
#
#   bash plugins/bazaar/evals/run-all.sh [-j <parallel>] [--sdk <sdk-src-dir>] [scenario.md | dir ...]
#
# -j        scenarios run in parallel (default 4). Each run has its own mock, workspace and port.
# --sdk     the Bazaar SDK's src/ directory for check-references.mjs (or set BAZAAR_SDK_SRC).
#           Without it that check is SKIPPED (shown in the table, not a failure).
# Arguments limit the scenarios to those files or directories (default: all of scenarios/).
# Logs go to results/run-all/<timestamp>/. Exit 0 only if nothing failed.
# Scenarios are real claude sessions: a full run takes a while and costs money (see README.md).
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JOBS=4
SDK="${BAZAAR_SDK_SRC:-}"
TARGETS=()
while [ $# -gt 0 ]; do
  case "$1" in
    -j) JOBS="$2"; shift 2 ;;
    --sdk) SDK="$2"; shift 2 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) TARGETS+=("$1"); shift ;;
  esac
done
[ ${#TARGETS[@]} -eq 0 ] && TARGETS=("$HERE/scenarios")

LOGDIR="$HERE/results/run-all/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$LOGDIR"

# Scenario files: Markdown with frontmatter (RESULTS.md and other notes have none).
SCENARIOS=()
while IFS= read -r f; do
  head -1 "$f" | grep -qx -- '---' && SCENARIOS+=("$f")
done < <(for t in "${TARGETS[@]}"; do
  if [ -d "$t" ]; then find "$t" -name '*.md' -type f; else echo "$t"; fi
done | sort -u)

name_of() { local d; d="$(basename "$(dirname "$1")")"; echo "$d/$(basename "$1" .md)"; }

run_scenario() {
  local f="$1" n log
  n="$(name_of "$f")"
  log="$LOGDIR/${n//\//__}.log"
  bash "$HERE/run.sh" "$f" >"$log" 2>&1
  echo $? >"$log.exit"
}

echo "Running ${#SCENARIOS[@]} scenarios ($JOBS at a time); logs in $LOGDIR"
running=0
for f in "${SCENARIOS[@]}"; do
  run_scenario "$f" &
  running=$((running + 1))
  if [ "$running" -ge "$JOBS" ]; then wait -n; running=$((running - 1)); fi
done

# Non-scenario checks run while the last scenarios finish.
( bash "$HERE/test-template.sh" >"$LOGDIR/test-template.log" 2>&1; echo $? >"$LOGDIR/test-template.log.exit" ) &
( cd "$HERE/../mcp" && npm test >"$LOGDIR/mcp-npm-test.log" 2>&1; echo $? >"$LOGDIR/mcp-npm-test.log.exit" )
if [ -n "$SDK" ]; then
  node "$HERE/check-references.mjs" "$SDK" >"$LOGDIR/check-references.log" 2>&1
  echo $? >"$LOGDIR/check-references.log.exit"
fi
wait

fails=0
row() { printf '%-6s %-42s %s\n' "$1" "$2" "$3"; }
verdict() { # <logfile> -> PASS | FAIL (exit N) | HARNESS ERROR
  local code
  code="$(cat "$1.exit" 2>/dev/null || echo missing)"
  case "$code" in
    0) echo PASS ;;
    2) echo ERROR ;;
    *) echo FAIL ;;
  esac
}
echo
row RESULT CHECK DETAIL
row ------ ----- ------
for f in "${SCENARIOS[@]}"; do
  n="$(name_of "$f")"
  log="$LOGDIR/${n//\//__}.log"
  v="$(verdict "$log")"
  detail="$(grep -Eo 'results/[^ ]+\.md' "$log" | tail -1)"
  if [ "$v" != PASS ]; then
    fails=$((fails + 1))
    failed_rows="$(grep -E '^  FAIL ' "$log" | head -3 | sed 's/^  FAIL  //' | cut -c1-90 | paste -sd ';' -)"
    detail="${detail:-$log} ${failed_rows:+- $failed_rows}"
  fi
  row "$v" "$n" "$detail"
done
for c in test-template mcp-npm-test; do
  v="$(verdict "$LOGDIR/$c.log")"
  [ "$v" != PASS ] && fails=$((fails + 1))
  row "$v" "$c" "$LOGDIR/$c.log"
done
if [ -n "$SDK" ]; then
  v="$(verdict "$LOGDIR/check-references.log")"
  [ "$v" != PASS ] && fails=$((fails + 1))
  row "$v" check-references "$(tail -1 "$LOGDIR/check-references.log")"
else
  row SKIP check-references "no SDK path: pass --sdk <bazaar>/sdk/src or set BAZAAR_SDK_SRC"
fi
echo
if [ "$fails" -eq 0 ]; then echo "All checks passed."; else echo "$fails check(s) failed. Logs: $LOGDIR"; fi
[ "$fails" -eq 0 ]
