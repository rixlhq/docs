#!/usr/bin/env bash
# Tests scripts/rollback/resolve-target.sh with a stubbed wrangler: which
# target a manual rollback picks, and when it refuses. Run: mise run test
set -euo pipefail

SRC="$(cd "$(dirname "$0")/../scripts/rollback" && pwd)"
failures=0

# resolve <name> <want "exit | TARGET"> <status-json> <list-json> [VERSION_ID] [text the output must contain]
resolve() {
  local name="$1" want="$2" status="$3" list="$4" version="${5:-}" text="${6:-}"
  local dir code=0 got
  dir=$(mktemp -d)
  mkdir "${dir}/bin"
  cat > "${dir}/bin/wrangler" <<'WRANGLER'
#!/usr/bin/env bash
case "$1 $2" in
  "deployments status") echo "${STUB_STATUS}" ;;
  "deployments list") echo "${STUB_LIST}" ;;
  *) echo '{"annotations":{"workers/tag":"tag"}}' ;;
esac
WRANGLER
  chmod +x "${dir}/bin/wrangler"
  cp "${SRC}"/resolve-target.sh "${SRC}"/pick-target.jq "${dir}/"
  touch "${dir}/env"
  PATH="${dir}/bin:${PATH}" WORKER=app VERSION_ID="${version}" GITHUB_ENV="${dir}/env" \
    STUB_STATUS="${status}" STUB_LIST="${list}" bash "${dir}/resolve-target.sh" >"${dir}/out" 2>&1 || code=$?
  got="${code} | $(grep '^TARGET=' "${dir}/env" | cut -d= -f2 || true)"
  if [ "${got}" = "${want}" ] && { [ -z "${text}" ] || grep -qF -- "${text}" "${dir}/out"; }; then
    echo "ok   resolve-target: ${name}"
  else
    echo "FAIL resolve-target: ${name}: want '${want}'${text:+ and output containing \"${text}\"}, got '${got}'"
    sed 's/^/     /' "${dir}/out"
    failures=$((failures + 1))
  fi
  rm -rf "${dir}"
}

d() { # d <id> <created_on> <message> <version@pct>...
  local id="$1" created="$2" msg="$3"
  shift 3
  printf '%s\n' "$@" | jq -R 'split("@") | {version_id: .[0], percentage: (.[1] | tonumber)}' | jq -s \
    --arg id "${id}" --arg c "${created}" --arg m "${msg}" '{id: $id, created_on: $c, annotations: {"workers/message": $m}, versions: .}'
}

# The message restore-on-abort.sh deploys with, read from the script itself:
# resolve-target.sh recognises the cleanup by it, so rewording one without the
# other must fail here.
CLEANUP_MESSAGE=$(sed -n 's/.*--message "\([^"]*\)".*/\1/p' "${SRC}/../rollout/restore-on-abort.sh")
[ -n "${CLEANUP_MESSAGE}" ] || { echo "FAIL could not read the cleanup message from restore-on-abort.sh"; exit 1; }

# The prefixes rollout/run.sh's restore_old deploys with when the rollout
# puts the old version back itself (a Sentry rollback, a 0% rejection), read
# from run.sh for the same reason.
# shellcheck disable=SC2016 # matches the literal ${...} text in the script
mapfile -t RESTORE_PREFIXES < <(sed -n 's/.*restore_old "\([a-z]*\) \${TAG}: .*/\1/p' "${SRC}/../rollout/run.sh")
[ "${#RESTORE_PREFIXES[@]}" -eq 2 ] || { echo "FAIL expected two restore_old messages in rollout/run.sh, found ${#RESTORE_PREFIXES[@]}"; exit 1; }

# History of a rollout cancelled at 50% by this rollback: B (2nd) was serving,
# C was ramping, the cleanup put B back.
PREV=$(d d1 2026-11-01 "rollout A: 100%" A@100)
BASE=$(d d2 2026-11-02 "rollout B: 100%" B@100)
ZERO=$(d d3 2026-11-03 "rollout C: add at 0%" B@100 C@0)
HALF=$(d d4 2026-11-03T01 "rollout C: 50%" B@50 C@50)
CLEAN=$(d d5 2026-11-03T02 "${CLEANUP_MESSAGE}" B@100)
ALL=$(jq -s . <<<"${CLEAN} ${HALF} ${ZERO} ${BASE} ${PREV}")

resolve "after a cancelled rollout's cleanup: refuses rather than skip B" "1 | " "${CLEAN}" "${ALL}"
resolve "the refusal says traffic is already back on B" "1 | " "${CLEAN}" "${ALL}" "" "already back on B"
resolve "the refusal lists the older version to pass" "1 | " "${CLEAN}" "${ALL}" "" "version-id set to one of: A ("
resolve "after cleanup, an explicit version still works" "0 | A" "${CLEAN}" "${ALL}" A
resolve "mid-ramp (no cleanup ran): the old version" "0 | B" "${HALF}" "$(jq -s . <<<"${HALF} ${ZERO} ${BASE} ${PREV}")"
resolve "mid-ramp, an explicit version wins over the automatic pick" "0 | A" "${HALF}" "$(jq -s . <<<"${HALF} ${ZERO} ${BASE} ${PREV}")" A
for prefix in "${RESTORE_PREFIXES[@]}"; do
  RESTORED=$(d d5 2026-11-03T02 "${prefix} C: the reason" B@100)
  resolve "after the rollout's own '${prefix}': refuses rather than skip B" "1 | " "${RESTORED}" "$(jq -s . <<<"${RESTORED} ${HALF} ${ZERO} ${BASE} ${PREV}")"
done
# A manual rollback's own message (rollback/run.sh), read from the script.
# shellcheck disable=SC2016 # matches the literal ${...} text in the script
MANUAL_PREFIX=$(sed -n 's/.*--message "\([a-z ]*\) \${TARGET}".*/\1/p' "${SRC}/run.sh")
[ -n "${MANUAL_PREFIX}" ] || { echo "FAIL could not read the manual rollback message from rollback/run.sh"; exit 1; }
MANUAL=$(d d7 2026-11-05 "${MANUAL_PREFIX} B" B@100)
MANUAL_ALL=$(jq -s . <<<"${MANUAL} $(d d6 2026-11-04 "rollout C: 100%" C@100) ${HALF} ${ZERO} ${BASE} ${PREV}")
resolve "after a manual rollback: refuses rather than roll forward to C" "1 | " "${MANUAL}" "${MANUAL_ALL}"
resolve "after a manual rollback, an explicit version still works" "0 | A" "${MANUAL}" "${MANUAL_ALL}" A
resolve "after a manual rollback, the refusal marks the version it rolled away from" "1 | " "${MANUAL}" "${MANUAL_ALL}" "" \
  "C (2026-11-04, the version this restore moved away from), A (2026-11-01)"
# C rolled out again after the manual rollback and was cancelled at 50%: the
# deployment before the cleanup is a split, so nothing is marked.
RECLEAN=$(d d9 2026-11-06T01 "${CLEANUP_MESSAGE}" B@100)
RECLEAN_ALL=$(jq -s . <<<"${RECLEAN} $(d d8 2026-11-06 "rollout C: 50%" B@50 C@50) ${MANUAL} $(d d6 2026-11-04 "rollout C: 100%" C@100) ${PREV}")
resolve "after a cancelled re-rollout, a version only half-serving before it is not marked" "1 | " "${RECLEAN}" "${RECLEAN_ALL}" "" \
  "one of: C (2026-11-04), A (2026-11-01)"
resolve "after a finished rollout: the version before it" "0 | B" \
  "$(d d6 2026-11-04 "rollout C: 100%" C@100)" "$(jq -s . <<<"$(d d6 2026-11-04 "rollout C: 100%" C@100) ${HALF} ${ZERO} ${BASE} ${PREV}")"

[ "${failures}" -eq 0 ] || { echo "${failures} failed"; exit 1; }
