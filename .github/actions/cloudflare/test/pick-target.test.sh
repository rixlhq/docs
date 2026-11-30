#!/usr/bin/env bash
# Tests scripts/rollback/pick-target.jq against the deployment histories a
# rollout leaves behind. Run: mise run test
set -euo pipefail

JQ="$(dirname "$0")/../scripts/rollback/pick-target.jq"
failures=0

# deployment <id> <created_on> <version@pct>...
deployment() {
  local id="$1" created="$2"
  shift 2
  local versions
  versions=$(printf '%s\n' "$@" | jq -R 'split("@") | {version_id: .[0], percentage: (.[1] | tonumber)}' | jq -s .)
  jq -n --arg id "${id}" --arg c "${created}" --argjson v "${versions}" '{id: $id, created_on: $c, versions: $v}'
}

# expect <name> <want> <current deployment> <history deployment>...
expect() {
  local name="$1" want="$2" current="$3"
  shift 3
  local got
  got=$(printf '%s\n' "$@" | jq -s . | jq -r --argjson current "${current}" -f "${JQ}")
  if [ "${got}" = "${want}" ]; then
    echo "ok   ${name}"
  else
    echo "FAIL ${name}: want '${want}', got '${got}'"
    failures=$((failures + 1))
  fi
}

current=$(deployment d5 05 NEW@100)
expect "after a full rollout, the version before it" OLD "${current}" \
  "$(deployment d1 01 OLD@100)" "$(deployment d2 02 OLD@100 NEW@0)" \
  "$(deployment d3 03 OLD@90 NEW@10)" "$(deployment d4 04 OLD@50 NEW@50)" "${current}"

current=$(deployment d4 04 OLD@50 NEW@50)
expect "mid-ramp, the old version still in the deployment" OLD "${current}" \
  "$(deployment d1 01 OLD@100)" "$(deployment d2 02 OLD@100 NEW@0)" "${current}"

current=$(deployment d3 03 CUR@100)
expect "after a failed rollout's auto-rollback, not the version serving" PREV "${current}" \
  "$(deployment d0 00 PREV@100)" "$(deployment d1 01 CUR@100)" \
  "$(deployment d2 02 CUR@100 BAD@0)" "${current}"

current=$(deployment d3 03 CUR@100)
expect "after a cancelled staged rollback, not the version serving" PREV "${current}" \
  "$(deployment d0 00 PREV@100)" "$(deployment d1 01 CUR@100)" \
  "$(deployment d2 02 CUR@100 PREV@0)" "${current}"

current=$(deployment d1 01 ONLY@100)
expect "no earlier version: empty, so the run asks for a version-id" "" "${current}" "${current}"

[ "${failures}" -eq 0 ] || exit 1
