#!/usr/bin/env bash
# Moves traffic to the new version in steps and checks it at each one.
#
#   1. add the new version at 0% (a version override only reaches a version
#      in the current deployment), then smoke-check it. A failure here
#      rejects it: it leaves the deployment before any user got it, and the
#      run turns red.
#   2. for each RAMP step: deploy the split and soak WATCH_MINUTES
#      (FINAL_WATCH_MINUTES at 100%), asking Sentry every minute
#      (sentry-gate.sh), then run the same smoke check report-only. Only
#      errors real users hit on the new version roll it back.
#
# In: WORKER, TAG, OLD_TAG, NEW_VERSION_ID, OLD_VERSION_ID, RAMP,
#     WATCH_MINUTES, FINAL_WATCH_MINUTES, SMOKE_URLS,
#     SENTRY_PROJECT (empty: no Sentry gate) and what sentry-gate.sh reads,
#     BOOT_CHECK_URLS (empty: no browser check) and what boot-check.cjs reads,
#     SMOKE_PREVIEW_SUBDOMAIN (docs only, see target).
set -euo pipefail

# DOCS DIVERGENCE from rixlhq/github-actions: docs.rixl.com ignores the
# override header for HTML, so checks go to the new version's preview URL.
# With one version deployed (first deploy, 100%) the real host is checked
# instead, as upstream does since its 4973630.
target() {
  local url="$1" label="$2"
  case "${label}" in "100%" | "first deploy") echo "${url}"; return ;; esac
  [ -n "${SMOKE_PREVIEW_SUBDOMAIN:-}" ] || { echo "${url}"; return; }
  echo "https://${NEW_VERSION_ID:0:8}-${WORKER}.${SMOKE_PREVIEW_SUBDOMAIN}$(sed -E 's|https?://[^/]+||' <<<"${url}")"
}

# Retries the deploy that restores the old version, then reads the
# deployment back: a rollback that silently failed must page a person, not
# log a success. Exits 0 only once the old version is confirmed at 100%.
restore_old() {
  local reason="$1" attempt
  for attempt in 1 2 3; do
    wrangler versions deploy "${OLD_VERSION_ID}@100" \
      --name "${WORKER}" -y --message "${reason}" && break
    echo "::warning::restore attempt ${attempt} failed"
    sleep 5
  done
  # Read-back: Cloudflare reads can lag or blip, so confirm with retries —
  # a single failed status read must not cry "rollback failed" when it worked.
  for attempt in 1 2 3; do
    sleep 5
    if wrangler deployments status --name "${WORKER}" --json \
      | jq -e --arg id "${OLD_VERSION_ID}" \
        '.versions | length == 1 and .[0].version_id == $id and .[0].percentage == 100' >/dev/null; then
      echo "Confirmed ${WORKER} is back on ${OLD_VERSION_ID} at 100%."
      return 0
    fi
  done
  echo "::error::ROLLBACK FAILED — ${WORKER} did not return to ${OLD_VERSION_ID} at 100%. Manual intervention required NOW."
  return 1
}

rollback() {
  echo "::error::${1} — rolling ${WORKER} back to ${OLD_VERSION_ID} at 100%"
  restore_old "rollback ${TAG}: ${1}"
  exit 1
}

# At 0% no user has the new version, so removing it is not a rollback.
reject() {
  echo "::error::${1} — ${TAG} never took traffic; ${WORKER} stays on ${OLD_VERSION_ID}"
  restore_old "rejected ${TAG}: ${1}"
  exit 1
}

# Exported: check_file runs in xargs subshells that don't see plain vars.
export OVERRIDE_HEADER="Cloudflare-Workers-Version-Overrides: ${WORKER}=\"${NEW_VERSION_ID}\""

# One startup file must answer 200 and — for JavaScript — with a JavaScript
# Content-Type. A status check alone passes the split-version failure: a
# missing chunk gets the SPA fallback, which is a 200 text/html page the
# browser then refuses to run.
check_file() {
  local file_url="$1" out code type
  out=$(curl -s --max-time 15 -o /dev/null -w '%{http_code} %{content_type}' -H "${OVERRIDE_HEADER}" "${file_url}") || {
    echo "::error::${file_url} request failed"
    return 1
  }
  code="${out%% *}"
  type="${out#* }"
  if [ "${code}" != "200" ]; then
    echo "::error::${file_url} returned ${code}, not 200"
    return 1
  fi
  # Classify on the path's real extension — a bare "*.js?"* glob also catches
  # .json/.jsp/.js.map, which are legitimately not JavaScript.
  case "${file_url%%[?#]*}" in
    *.js|*.mjs)
      case "${type}" in
        *javascript*|*ecmascript*) ;;
        *)
          echo "::error::${file_url} is ${type}, not JavaScript — the SPA fallback is answering for a missing file"
          return 1
          ;;
      esac
      ;;
    *)
      case "${type}" in
        text/html*)
          echo "::error::${file_url} is HTML — the SPA fallback is answering for a missing file"
          return 1
          ;;
      esac
      ;;
  esac
  return 0
}

smoke() {
  local label="$1"
  local failed=""
  [ -n "${SMOKE_URLS}" ] || echo "::warning::no smoke urls configured, skipping the curl checks"
  for url in ${SMOKE_URLS//,/ }; do
    url=$(target "${url}" "${label}")
    echo "smoke ${label}: ${url}"
    body=$(curl -s --max-time 15 -o /dev/null -w '%{http_code}' -H "${OVERRIDE_HEADER}" "${url}") || failed=1
    if [ "${body}" != "200" ]; then
      echo "::error::${url} returned ${body}, not 200"
      failed=1
      continue
    fi
    # The page loads; now prove every startup file it names does too. Only
    # checking the entry bundle misses the real breakage: the entry loads
    # fine while the lazy chunk it imports is missing on this version.
    host=$(echo "${url}" | sed -E 's|https?://([^/]+).*|\1|')
    scheme=$(echo "${url}" | sed -E 's|(https?)://.*|\1|')
    html=$(curl -sf --max-time 15 -H "${OVERRIDE_HEADER}" "${url}") || {
      echo "::error::could not fetch ${url}"
      failed=1
    }
    # The extension must end at the quote/query/fragment — bare \.js also
    # matches .json/.jsp, and manifest.json is not a script.
    files=()
    while IFS= read -r f; do
      case "${f}" in
        http*) files+=("${f}") ;;
        //*)   files+=("${scheme}:${f}") ;;
        /*)    files+=("${scheme}://${host}${f}") ;;
        *)     files+=("${scheme}://${host}/${f}") ;;
      esac
    done < <(
      grep -oE '(src|href)="[^"]+\.(js|css|mjs)([?#][^"]*)?"' <<<"${html:-}" |
        cut -d'"' -f2 | sort -u
    )
    if [ "${#files[@]}" -eq 0 ]; then
      echo "::error::no startup files found on ${url} — page looks broken"
      failed=1
      continue
    fi
    echo "checking ${#files[@]} startup files on ${url}"
    # shellcheck disable=SC2016 # $1 is the subshell's arg, not run.sh's
    if ! printf '%s\n' "${files[@]}" | xargs -P 8 -I {} bash -c 'check_file "$1"' _ {}; then
      failed=1
    fi
  done
  if [ -n "${BOOT_CHECK_URLS:-}" ]; then
    local boot_urls=()
    for url in ${BOOT_CHECK_URLS//,/ }; do boot_urls+=("$(target "${url}" "${label}")"); done
    echo "boot check ${label}: ${boot_urls[*]}"
    node "$(dirname "$0")/boot-check.cjs" "${boot_urls[@]}" || failed=1
  fi
  [ -z "${failed}" ]
}
export -f check_file


# Asks Sentry about the window since this step began. At 100% the old
# release no longer serves, so only new issues count, not the rate compared.
# A gate that cannot answer (exit 2) is not benign: rolling blind is the
# failure this step exists to catch. Three consecutive unknowns roll back —
# rare during a real outage, but advancing unjudged is worse.
UNKNOWN_LIMIT=3
unknowns=0
last_healthy=""
judge() {
  local label="$1" minutes="$2" issues_only=false verdict status=0
  [ "${label}" = "100%" ] && issues_only=true
  verdict=$(SENTRY_WINDOW_MINUTES="${minutes}" SENTRY_ISSUES_ONLY="${issues_only}" \
    bash "$(dirname "$0")/sentry-gate.sh") || status=$?
  case "${status}" in
    0)
      unknowns=0
      last_healthy="${verdict}"
      ;;
    1)
      rollback "Sentry at ${label} after ${minutes}m: ${verdict}"
      ;;
    *)
      last_healthy=""
      unknowns=$((unknowns + 1))
      echo "::warning::${verdict} at ${label} — unknown verdict ${unknowns}/${UNKNOWN_LIMIT}"
      if [ "${unknowns}" -ge "${UNKNOWN_LIMIT}" ]; then
        rollback "Sentry unreachable for ${UNKNOWN_LIMIT} consecutive checks at ${label}"
      fi
      ;;
  esac
}

# Holds a step for <minutes>, asking Sentry every minute so a release that
# hurts users is rolled back within about a minute, not at the soak's end.
soak() {
  local label="$1" minutes="$2" m
  [ "${minutes}" -gt 0 ] || return 0
  echo "Watching ${label} for ${minutes}m"
  last_healthy=""
  for ((m = 1; m <= minutes; m++)); do
    sleep 60
    [ -z "${SENTRY_PROJECT}" ] || judge "${label}" "${m}"
  done
  [ -z "${SENTRY_PROJECT}" ] || report_data "${label}" "${minutes}"
}

# What the last check, over the whole soak, saw. Zero sessions leaves the
# error-rate check nothing to compare: say so instead of passing silently.
report_data() {
  local label="$1" minutes="$2" min="${SENTRY_MIN_USERS:-3}" sessions users line
  sessions=$(sed -n 's/.*sessions=\([0-9]*\).*/\1/p' <<<"${last_healthy}" | tail -1)
  users=$(sed -n 's/.*issue_users=\([0-9]*\).*/\1/p' <<<"${last_healthy}" | tail -1)
  if [ -z "${sessions}" ]; then
    line="Sentry gave no verdict on the full ${minutes}m at ${label}: the last check could not reach it"
    echo "::warning::${line}"
  elif [ "${sessions}" -lt "${min}" ]; then
    line="little Sentry data at ${label}: ${sessions} sessions on ${TAG} in ${minutes}m, too few to judge the error rate (needs ${min}); new issues reached ${users:-0} users"
    echo "::warning::${line}"
  else
    line="Sentry at ${label}: ${sessions} sessions on ${TAG} in ${minutes}m, new issues reached ${users:-0} users, healthy"
    echo "${line}"
  fi
  [ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "- ${line}" >> "${GITHUB_STEP_SUMMARY}" || true
}

if [ -z "${OLD_VERSION_ID}" ]; then
  echo "First deploy — straight to 100%."
  wrangler versions deploy "${NEW_VERSION_ID}@100" \
    --name "${WORKER}" -y --message "first deploy ${TAG}"
  # Nothing to roll back to, but the smoke still runs: a broken first
  # release must turn the job red with the real diagnosis, not go green.
  smoke "first deploy" || {
    echo "::error::first deploy ${TAG} is live at 100% but failed the smoke checks — the release is broken; fix and redeploy"
    exit 1
  }
  exit 0
fi

# A ramp that does not end at 100 leaves a live split serving mixed
# traffic forever after a green run — catch the typo before any move.
if [ "${RAMP##*,}" != "100" ]; then
  echo "::error::RAMP '${RAMP}' does not end at 100 — a rollout must finish with the new version on all traffic."
  exit 1
fi

# Add the new version to the deployment at 0% so the override header
# can reach it without routing real users to it.
echo "Adding ${NEW_VERSION_ID} at 0%"
wrangler versions deploy "${OLD_VERSION_ID}@100" "${NEW_VERSION_ID}@0" \
  --name "${WORKER}" -y --message "rollout ${TAG}: add at 0%" \
  || rollback "deploy to 0% failed"

smoke "0%" || reject "checks failed at 0%"

# Once users are on it, checks only report; Sentry decides (soak).
for p in ${RAMP//,/ }; do
  if [ "${p}" = "100" ]; then
    echo "Moving to 100%"
    wrangler versions deploy "${NEW_VERSION_ID}@100" \
      --name "${WORKER}" -y --message "rollout ${TAG}: 100%" \
      || rollback "deploy to 100% failed"
    soak "100%" "${FINAL_WATCH_MINUTES}"
  else
    echo "Moving to ${p}%"
    wrangler versions deploy "${OLD_VERSION_ID}@$((100 - p))" "${NEW_VERSION_ID}@${p}" \
      --name "${WORKER}" -y --message "rollout ${TAG}: ${p}%" \
      || rollback "deploy to ${p}% failed"
    soak "${p}%" "${WATCH_MINUTES}"
  fi
  smoke "${p}%" || echo "::warning::checks failed at ${p}% — report only; Sentry decides rollbacks"
done

echo "Rollout of ${TAG} complete on ${WORKER}."
