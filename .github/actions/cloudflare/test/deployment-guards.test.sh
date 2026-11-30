#!/usr/bin/env bash
# Tests scripts/rollout/read-deployment.sh and restore-on-abort.sh with a
# stubbed wrangler: which deployment states stop the run, which pass, and
# when the cleanup step redeploys the old version. Run: mise run test
set -euo pipefail

SRC="$(cd "$(dirname "$0")/../scripts/rollout" && pwd)"
failures=0

# read_deployment <name> <want exit | OLD_VERSION_ID> <status-json | "fail">
#   [versions-json] [FIRST_DEPLOY] [list-json | "fail"]
read_deployment() {
  local name="$1" want="$2" status="$3" versions="${4:-[]}" first="${5:-}" list="${6:-[]}"
  local dir env_file status_code=0 got
  dir=$(mktemp -d)
  env_file="${dir}/env"
  touch "${env_file}"
  mkdir "${dir}/bin"
  cat > "${dir}/bin/wrangler" <<'WRANGLER'
#!/usr/bin/env bash
if [ "$1" = "deployments" ] && [ "$2" = "status" ]; then
  [ "${STUB_STATUS}" = "fail" ] && exit 1
  echo "${STUB_STATUS}"
elif [ "$1" = "deployments" ] && [ "$2" = "list" ]; then
  [ "${STUB_LIST:-[]}" = "fail" ] && exit 1
  echo "${STUB_LIST:-[]}"
elif [ "$1" = "versions" ] && [ "$2" = "view" ]; then
  echo "${STUB_VIEW:-{\}}"
else
  echo "${STUB_VERSIONS:-[]}"
fi
WRANGLER
  chmod +x "${dir}/bin/wrangler"
  PATH="${dir}/bin:${PATH}" WORKER=app GITHUB_ENV="${env_file}" FIRST_DEPLOY="${first}" \
    STUB_STATUS="${status}" STUB_VERSIONS="${versions}" STUB_LIST="${list}" \
    bash "${SRC}/read-deployment.sh" >"${dir}/out" 2>&1 || status_code=$?
  got="${status_code} | $(grep '^OLD_VERSION_ID=' "${env_file}" | cut -d= -f2 || true)"
  # WANT_TAG set: OLD_TAG must match too.
  [ -n "${WANT_TAG:-}" ] && got="${got} | $(grep '^OLD_TAG=' "${env_file}" | cut -d= -f2 || true)"
  if [ "${got}" = "${want}" ]; then
    echo "ok   read-deployment: ${name}"
  else
    echo "FAIL read-deployment: ${name}: want '${want}', got '${got}'"
    sed 's/^/     /' "${dir}/out"
    failures=$((failures + 1))
  fi
  rm -rf "${dir}"
}

# restore_on_abort <name> <want> <status-json> [OLD_VERSION_ID]
#   want: "<exit> | <successful deploy calls>"
# The wrangler stub is stateful: after any successful deploy call,
# `deployments status` reports the old version back at 100%. Call with
# STUB_DEPLOY_FAIL=N to make the first N deploy attempts exit 1.
restore_on_abort() {
  local name="$1" want="$2" status="$3" old="${4:-OLD}"
  local dir status_code=0 got
  dir=$(mktemp -d)
  mkdir "${dir}/bin"
  cat > "${dir}/bin/wrangler" <<'WRANGLER'
#!/usr/bin/env bash
if [ "$1" = "deployments" ]; then
  if grep -q deploy "${STUB_DIR}/deploys.log" 2>/dev/null; then
    echo '{"versions":[{"version_id":"OLD","percentage":100}]}'
  else
    echo "${STUB_STATUS}"
  fi
elif [ "$1" = "versions" ] && [ "$2" = "deploy" ]; then
  n=$(( $(cat "${STUB_DIR}/attempts" 2>/dev/null || echo 0) + 1 ))
  echo "${n}" > "${STUB_DIR}/attempts"
  [ "${n}" -le "${STUB_DEPLOY_FAIL:-0}" ] && exit 1
  echo "deploy" >> "${STUB_DIR}/deploys.log"
fi
exit 0
WRANGLER
  printf '#!/usr/bin/env bash\nexit 0\n' > "${dir}/bin/sleep"
  chmod +x "${dir}/bin/"*
  touch "${dir}/deploys.log"
  PATH="${dir}/bin:${PATH}" WORKER=app OLD_VERSION_ID="${old}" NEW_VERSION_ID=NEW \
    STUB_DIR="${dir}" STUB_STATUS="${status}" \
    bash "${SRC}/restore-on-abort.sh" >"${dir}/out" 2>&1 || status_code=$?
  got="${status_code} | $(grep -c deploy "${dir}/deploys.log" || true)"
  if [ "${got}" = "${want}" ]; then
    echo "ok   restore-on-abort: ${name}"
  else
    echo "FAIL restore-on-abort: ${name}: want '${want}', got '${got}'"
    sed 's/^/     /' "${dir}/out"
    failures=$((failures + 1))
  fi
  rm -rf "${dir}"
}

SPLIT='{"versions":[{"version_id":"OLD","percentage":90},{"version_id":"NEW","percentage":10}]}'
SINGLE='{"versions":[{"version_id":"OLD","percentage":100}]}'
EMPTY='{"versions":[]}'
TAGGED='[{"id":"OLD","annotations":{"workers/tag":"abc123def456"}}]'

# read-deployment — issue 9 (read errors fail closed) + issue 11 (no splits)
read_deployment "a read error fails the run, it is not a first deploy" "1 | " "fail"
read_deployment "a live split refuses to start" "1 | " "${SPLIT}"
read_deployment "a single serving version becomes old" "0 | OLD" "${SINGLE}" "${TAGGED}"
# `versions list` returns only the 10 newest uploads; the serving version
# can be older (after a manual rollback, or uploads that never rolled out).
STUB_VIEW='{"id":"OLD","annotations":{"workers/tag":"abc123def456"}}' WANT_TAG=1 \
  read_deployment "the serving version's tag is found when it is older than the newest uploads" \
  "0 | OLD | abc123def456" "${SINGLE}" '[{"id":"NEWER","annotations":{"workers/tag":"999999999999"}}]'
read_deployment "empty deployment without the flag refuses" "1 | " "${EMPTY}"
read_deployment "empty deployment with first-deploy passes" "0 | " "${EMPTY}" "[]" "true"
read_deployment "status error + empty list + flag is a first deploy" "0 | " "fail" "[]" "true" "[]"
read_deployment "status error + list fails + flag still fails" "1 | " "fail" "[]" "true" "fail"
read_deployment "status error + list shows deployments + flag fails" "1 | " \
  "fail" "[]" "true" '[{"id":"d1"}]'

# restore-on-abort — issue 10
restore_on_abort "never moved traffic (no OLD): nothing to do" "0 | 0" "${SINGLE}" ""
restore_on_abort "mid-ramp split still ours: restores old" "0 | 1" "${SPLIT}"
STUB_DEPLOY_FAIL=2 restore_on_abort "deploy fails twice, third lands: restores old" "0 | 1" "${SPLIT}"
STUB_DEPLOY_FAIL=9 restore_on_abort "deploy never lands: red with manual-intervention error" "1 | 0" "${SPLIT}"
restore_on_abort "0% add left OLD@100+NEW@0: restores old" \
  "0 | 1" '{"versions":[{"version_id":"OLD","percentage":100},{"version_id":"NEW","percentage":0}]}'
restore_on_abort "already OLD@100 (run's own rollback): untouched" "0 | 0" "${SINGLE}"
restore_on_abort "a third version at 100% (manual rollback): untouched" \
  "0 | 0" '{"versions":[{"version_id":"OTHER","percentage":100}]}'
restore_on_abort "rollout finished NEW@100: untouched" \
  "0 | 0" '{"versions":[{"version_id":"NEW","percentage":100}]}'
restore_on_abort "another run's split without our NEW: untouched" \
  "0 | 0" '{"versions":[{"version_id":"OLD","percentage":50},{"version_id":"OTHER","percentage":50}]}'

[ "${failures}" -eq 0 ] || { echo "${failures} failed"; exit 1; }
