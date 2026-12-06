#!/usr/bin/env bash
# shellcheck disable=SC2016 # gate bodies expand inside the stub, not here
# Tests scripts/rollout/run.sh's decisions with wrangler, sleep and the Sentry
# gate stubbed: what rejects at 0%, what rolls back and when, what only
# reports. Run: mise run test
set -euo pipefail

SRC="$(cd "$(dirname "$0")/../scripts/rollout" && pwd)"
failures=0

# scenario <name> <want> <smoke fails after> <sentry gate body>
#   want: "<exit> | <last deployment message> | <minutes soaked>", a glob
#   smoke fails after: the stubbed curl answers 500 once the last deployment
#   message contains this text
#   gate body: shell run by the stubbed sentry-gate.sh, which sees
#   SENTRY_WINDOW_MINUTES and SENTRY_ISSUES_ONLY as the real one does
#
# The curl stub: -w '%{http_code}' answers with the status; -w with
# content_type answers "code type"; anything else is the page fetch, which
# returns STUB_HTML (three startup files). STUB_BAD_STATUS / STUB_BAD_TYPE,
# when set, are URLs whose asset answers 500 / text/html instead.
scenario() {
  local name="$1" want="$2" fail_at="$3" gate="$4"
  local dir status=0 got
  dir=$(mktemp -d)
  cp "${SRC}/run.sh" "${dir}/"
  printf '#!/usr/bin/env bash\necho "a release hurt users"\n%s\n' "${gate}" > "${dir}/sentry-gate.sh"
  mkdir "${dir}/bin"
  cat > "${dir}/bin/wrangler" <<'WRANGLER'
#!/usr/bin/env bash
printf "%s\n" "$*" >> "${STUB_DIR}/wrangler.log"
# restore_old reads the deployment back; report the old version at 100%.
[ "$1" = "deployments" ] && [ "$2" = "status" ] \
  && echo '{"versions":[{"version_id":"OLD","percentage":100}]}'
exit 0
WRANGLER
  # The soak sleeps 60s a minute; restore retries sleep 5 — log the arg so
  # the scenario's soaked-minute count only sees soak sleeps.
  printf '#!/usr/bin/env bash\necho "$1" >> "%s/sleep.log"\n' "${dir}" > "${dir}/bin/sleep"
  cat > "${dir}/bin/curl" <<'CURL'
#!/usr/bin/env bash
url="${!#}"
code=200
type=application/javascript
[ -n "${STUB_BAD_STATUS:-}" ] && [ "${url}" = "${STUB_BAD_STATUS}" ] && code=500
[ -n "${STUB_BAD_TYPE:-}" ] && [ "${url}" = "${STUB_BAD_TYPE}" ] && type=text/html
[ -n "${STUB_FAIL_AT:-}" ] && tail -1 "${STUB_DIR}/wrangler.log" | grep -qF -- "${STUB_FAIL_AT}" && code=500
fmt=""
prev=""
for a in "$@"; do [ "${prev}" = "-w" ] && fmt="$a"; prev="$a"; done
case "${fmt}" in
  *content_type*) echo "${code} ${type}" ;;
  *http_code*)    echo "${code}" ;;
  *)              [ "${code}" = 200 ] && echo "${STUB_HTML:-<script src=\"/main.js\"></script>}" || exit 22 ;;
esac
CURL
  # node only runs boot-check.cjs; STUB_BOOT_FAIL makes the app not boot.
  printf '#!/usr/bin/env bash\n[ -z "${STUB_BOOT_FAIL:-}" ] || { echo "::error::boot: app did not boot"; exit 1; }\necho "boot ok"\n' > "${dir}/bin/node"
  touch "${dir}/sleep.log" "${dir}/wrangler.log"
  chmod +x "${dir}/bin/"*
  STUB_DIR="${dir}" STUB_FAIL_AT="${fail_at}" \
    PATH="${dir}/bin:${PATH}" WORKER=app TAG=newtag OLD_TAG=oldtag NEW_VERSION_ID="${STUB_NEW-NEW}" OLD_VERSION_ID="${STUB_OLD-OLD}" \
    RAMP="10,50,100" WATCH_MINUTES=10 FINAL_WATCH_MINUTES=30 SMOKE_URLS="https://app.test/" \
    SENTRY_PROJECT="${SENTRY_PROJECT_UNDER_TEST-dashboard}" \
    BOOT_CHECK_URLS="${BOOT_UNDER_TEST-}" \
    bash "${dir}/run.sh" > "${dir}/out.log" 2>&1 || status=$?
  got="${status} | $(grep -- '--message' "${dir}/wrangler.log" | tail -1 | sed -E 's/.*--message (.*)$/\1/') | $(grep -c '^60$' "${dir}/sleep.log" || true)m"
  [ -z "${WANT_LOG:-}" ] || grep -qF -- "${WANT_LOG}" "${dir}/out.log" || got="${got} (log lacks '${WANT_LOG}')"
  # shellcheck disable=SC2053 # want is a glob on purpose
  if [[ "${got}" == ${want} ]]; then
    echo "ok   ${name}"
  else
    echo "FAIL ${name}: want '${want}', got '${got}'"
    sed 's/^/     /' "${dir}/out.log"
    failures=$((failures + 1))
  fi
  rm -rf "${dir}"
}

scenario "checks fail at 0%: rejected before any user" \
  "1 | rejected newtag: checks failed at 0% | 0m" "add at 0%" "exit 0"
# Files all answer correctly but the app does not start in a browser: the
# boot check alone must reject it before any user gets it.
BOOT_UNDER_TEST="https://app.test/" STUB_BOOT_FAIL=1 scenario "app does not boot at 0%: rejected before any user" \
  "1 | rejected newtag: checks failed at 0% | 0m" "" "exit 0"
BOOT_UNDER_TEST="https://app.test/" scenario "app boots at every step: rollout completes" \
  "0 | rollout newtag: 100% | 50m" "" "exit 0"
# A first deploy skips the ramp but not the smoke: a broken first release
# must go red, not green (nothing to roll back to).
STUB_OLD="" scenario "first deploy + healthy smoke: straight to 100%" \
  "0 | first deploy newtag | 0m" "none" "exit 0"
STUB_OLD="" STUB_BAD_TYPE="https://app.test/static/missing.js" \
  STUB_HTML='<script src="/static/main.js"></script><link rel="modulepreload" href="/static/missing.js">' \
  scenario "first deploy + a chunk as text/html: red, not green" \
  "1 | first deploy newtag | 0m" "none" "exit 0"
# The incident this guards against: every URL answers 200, but a missing
# chunk gets the SPA fallback — 200 text/html — which a status-only check
# passes and the browser cannot run.
STUB_BAD_TYPE="https://app.test/static/missing.js" \
  STUB_HTML='<script src="/static/main.js"></script><link rel="modulepreload" href="/static/missing.js">' \
  scenario "a chunk served as text/html at 0%: rejected" \
  "1 | rejected newtag: checks failed at 0% | 0m" "none" "exit 0"
STUB_BAD_STATUS="https://app.test/static/missing.js" \
  STUB_HTML='<script src="/static/main.js"></script><link rel="modulepreload" href="/static/missing.js">' \
  scenario "a chunk missing (500) at 0%: rejected" \
  "1 | rejected newtag: checks failed at 0% | 0m" "none" "exit 0"
# Regression: manifest.json / relative / query-string / protocol-relative
# URLs must not be misclassified as JavaScript or mangled (landing and
# iframe link /manifest.json today).
STUB_HTML='<script src="static/rel.js"></script><script src="/static/main.js?v=1"></script><link rel="modulepreload" href="//app.test/static/pre.js"><link rel="manifest" href="/manifest.json"><link href="/x.json5">' \
  scenario "manifest/relative/query/protocol-relative URLs: classified right, ramp completes" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"
scenario "checks fail at 10%, Sentry quiet: reported, ramp completes" \
  "0 | rollout newtag: 100% | 50m" "newtag: 10%" "exit 0"
scenario "Sentry quiet: every minute of every soak watched" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"
scenario "errors from minute 2 at 10%: rolled back then, not at the soak's end" \
  "1 | rollback newtag: Sentry at 10% after 2m: a release hurt users | 2m" "none" \
  '[ "${SENTRY_WINDOW_MINUTES}" = 2 ] && exit 1; exit 0'
# Also proves the rate rule is off only at 100%: issues-only during the ramp
# would roll back at 10%, not here.
scenario "new issues 5 minutes after 100%: rolled back in the final watch" \
  "1 | rollback newtag: Sentry at 100% after 5m: * | 25m" "none" \
  '[ "${SENTRY_ISSUES_ONLY}" = true ] && [ "${SENTRY_WINDOW_MINUTES}" = 5 ] && exit 1; exit 0'
# A gate that never answers is not benign: after 3 consecutive unknowns the
# run rolls back rather than advance unjudged (3 sleeps at 10%, then out).
scenario "Sentry unreachable: 3 unknowns roll back" \
  "1 | rollback newtag: Sentry unreachable for 3 consecutive checks at 10% | 3m" "none" "exit 2"
# A single blip holds that minute only — the next healthy verdict resumes.
scenario "one unknown verdict then healthy: ramp completes" \
  "0 | rollout newtag: 100% | 50m" "none" \
  '[ ! -f "${STUB_DIR}/blip" ] && touch "${STUB_DIR}/blip" && exit 2; exit 0'
WANT_LOG="::warning::little Sentry data at 10%: 0 sessions on newtag in 10m, too few to judge the error rate (needs 3)" \
  scenario "Sentry healthy on 0 sessions: completes, but warns the rate went unjudged" \
  "0 | rollout newtag: 100% | 50m" "none" 'echo "sessions=0 issue_users=0"; exit 0'
WANT_LOG="Sentry at 50%: 7 sessions on newtag in 10m, new issues reached 0 users, healthy" \
  scenario "Sentry healthy with sessions: reports the count" \
  "0 | rollout newtag: 100% | 50m" "none" 'echo "sessions=7 issue_users=0"; exit 0'
WANT_LOG="::warning::Sentry gave no verdict on the full 10m at 10%" \
  scenario "soak ends on an unknown check: no stale count, says Sentry was unreachable" \
  "0 | rollout newtag: 100% | 50m" "none" \
  '[ "${SENTRY_WINDOW_MINUTES}" = 10 ] && [ ! -f "${STUB_DIR}/u" ] && touch "${STUB_DIR}/u" && exit 2; echo "sessions=50 issue_users=0"; exit 0'
SENTRY_PROJECT_UNDER_TEST="" scenario "no sentry-project: no gate, ramp completes" \
  "0 | rollout newtag: 100% | 50m" "newtag: 50%" "exit 1"

# DOCS DIVERGENCE: checks go to the new version's preview URL.
WANT_LOG="smoke 0%: https://NEW-app.preview.test/" SMOKE_PREVIEW_SUBDOMAIN=preview.test \
  scenario "preview subdomain: the page check uses the preview URL" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"
STUB_BAD_TYPE="https://NEW-app.preview.test/main.js" SMOKE_PREVIEW_SUBDOMAIN=preview.test \
  scenario "preview subdomain: startup files are checked on the preview host" \
  "1 | rejected newtag: checks failed at 0% | 0m" "none" "exit 0"
WANT_LOG="boot check 0%: https://NEW-app.preview.test/en/home" SMOKE_PREVIEW_SUBDOMAIN=preview.test \
  BOOT_UNDER_TEST="https://app.test/en/home" \
  scenario "preview subdomain: the boot check uses the preview URL" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"
# Cloudflare names a version's preview host after the first 8 characters of
# its id (3662e1c3-rixl-docs.rixl-d8a.workers.dev for 3662e1c3-…).
WANT_LOG="smoke 0%: https://3662e1c3-app.preview.test/" SMOKE_PREVIEW_SUBDOMAIN=preview.test \
  STUB_NEW=3662e1c3-5b7a-4f0e-9d21-8c4b2a6e1f90 \
  scenario "preview subdomain: the host carries the version id's first 8 characters" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"
# With one version serving, the real host is the version under test.
WANT_LOG="smoke first deploy: https://app.test/" SMOKE_PREVIEW_SUBDOMAIN=preview.test STUB_OLD="" \
  scenario "first deploy with a preview subdomain: the page check uses the real host" \
  "0 | first deploy newtag | 0m" "none" "exit 0"
WANT_LOG="boot check first deploy: https://app.test/en/home" SMOKE_PREVIEW_SUBDOMAIN=preview.test STUB_OLD="" \
  BOOT_UNDER_TEST="https://app.test/en/home" \
  scenario "first deploy with a preview subdomain: the boot check uses the real host" \
  "0 | first deploy newtag | 0m" "none" "exit 0"
WANT_LOG="smoke 100%: https://app.test/" SMOKE_PREVIEW_SUBDOMAIN=preview.test \
  scenario "at 100% with a preview subdomain: the page check uses the real host" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"
WANT_LOG="boot check 100%: https://app.test/en/home" SMOKE_PREVIEW_SUBDOMAIN=preview.test \
  BOOT_UNDER_TEST="https://app.test/en/home" \
  scenario "at 100% with a preview subdomain: the boot check uses the real host" \
  "0 | rollout newtag: 100% | 50m" "none" "exit 0"

[ "${failures}" -eq 0 ] || { echo "${failures} failed"; exit 1; }
