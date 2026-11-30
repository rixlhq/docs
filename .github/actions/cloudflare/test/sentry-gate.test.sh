#!/usr/bin/env bash
# Tests scripts/rollout/sentry-gate.sh against a stubbed Sentry API (curl):
# what it reports when there is no baseline to compare with, and that the
# issue filter reaches Sentry.
# Run: mise run test
set -euo pipefail

SRC="$(cd "$(dirname "$0")/../scripts/rollout" && pwd)"
failures=0

# gate <name> <old sessions> <want exit> <want warning: yes|no>
gate() {
  local name="$1" old_sessions="$2" want_exit="$3" want_warning="$4" dir code=0 warned=no
  dir=$(mktemp -d)
  mkdir "${dir}/bin"
  cat > "${dir}/bin/curl" <<'CURL'
#!/usr/bin/env bash
url="" query=""
for arg in "$@"; do
  case "${arg}" in
    http*) url="${arg}" ;;
    query=*) query="${arg#query=}" ;;
  esac
done
case "${url}" in
  */projects/*) echo '{"id": "1"}' ;;
  */releases/*) echo "[{\"version\": \"${query}full\"}]" ;;
  */issues/*) echo "${query}" >> "${STUB_DIR}/issue-queries"; echo '[]' ;;
  */sessions/*)
    groups='{"by": {"release": "newtagnewtagfull", "session.status": "healthy"}, "totals": {"sum(session)": 100}}'
    if [ "${STUB_OLD_SESSIONS}" -gt 0 ]; then
      groups="${groups}, {\"by\": {\"release\": \"oldtagoldtagfull\", \"session.status\": \"healthy\"}, \"totals\": {\"sum(session)\": ${STUB_OLD_SESSIONS}}}"
    fi
    echo "{\"groups\": [${groups}]}" ;;
  *) exit 22 ;;
esac
CURL
  chmod +x "${dir}/bin/curl"
  PATH="${dir}/bin:${PATH}" STUB_DIR="${dir}" STUB_OLD_SESSIONS="${old_sessions}" \
    SENTRY_AUTH_TOKEN=t SENTRY_ORG=o SENTRY_PROJECT=p SENTRY_ENVIRONMENT=production SENTRY_URL=https://sentry.test \
    SENTRY_MIN_USERS=3 SENTRY_MAX_RATE_RATIO=2 TAG=newtagnewtag OLD_TAG="${OLD_TAG-oldtagoldtag}" SENTRY_WINDOW_MINUTES=10 \
    SENTRY_ISSUE_FILTER="${SENTRY_ISSUE_FILTER:-}" \
    bash "${SRC}/sentry-gate.sh" >"${dir}/out" 2>"${dir}/err" || code=$?
  grep -q '^::warning::' "${dir}/err" && warned=yes
  # WANT_QUERY set: the issues query must contain it.
  if [ -n "${WANT_QUERY:-}" ] && ! grep -qF -- "${WANT_QUERY}" "${dir}/issue-queries"; then
    code="issues query without ${WANT_QUERY}"
  fi
  if [ "${code}" = "${want_exit}" ] && [ "${warned}" = "${want_warning}" ]; then
    echo "ok   sentry-gate: ${name}"
  else
    echo "FAIL sentry-gate: ${name}: want exit ${want_exit} warning ${want_warning}, got exit ${code} warning ${warned}"
    sed 's/^/     /' "${dir}/out" "${dir}/err"
    failures=$((failures + 1))
  fi
  rm -rf "${dir}"
}

gate "old release has sessions: rates compared, no warning" 900 0 no
gate "old release has no sessions: healthy, but says the rate was not compared" 0 0 yes
OLD_TAG="" gate "serving version has no tag: healthy, but says the rate was not compared" 900 0 yes
SENTRY_ISSUE_FILTER='!boot_failure:true' WANT_QUERY='firstRelease:"newtagnewtagfull" !boot_failure:true' \
  gate "the issue filter (boot failures kept out) reaches the issues query" 900 0 no

[ "${failures}" -eq 0 ] || { echo "${failures} failed"; exit 1; }
