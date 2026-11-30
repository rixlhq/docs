#!/usr/bin/env bash
# Runs only on `if: cancelled() || failure()` — a run that died mid-rollout
# leaves the last split it set serving real traffic. This puts the old
# version back — but ONLY if the deployment still shows the state this run
# left: the manual Rollback workflow cancels this job on purpose, and
# restoring here would undo its rollback.
#
# In: WORKER, OLD_VERSION_ID + NEW_VERSION_ID (the pair this run was
#     splitting between; either empty means the run never got far enough to
#     touch traffic — nothing to do then).
set -euo pipefail

if [ -z "${OLD_VERSION_ID:-}" ] || [ -z "${NEW_VERSION_ID:-}" ]; then
  echo "Run never moved traffic — nothing to restore."
  exit 0
fi

CURRENT=$(wrangler deployments status --name "${WORKER}" --json) || {
  echo "::error::could not read ${WORKER}'s deployment — a traffic split MAY be live. Check and restore ${OLD_VERSION_ID} manually if so."
  exit 1
}
SPEC=$(jq -r '.versions | map("\(.version_id)@\(.percentage)") | join(" ")' <<<"${CURRENT}")

# Still-ours test: the only splits this run can leave contain exactly its
# OLD+NEW pair (OLD@100+NEW@0 after the 0% step, or a mid-ramp OLD@x+NEW@y).
# A split missing NEW — or any single-version deployment — is someone else's
# work (this run's own rollback, a finished rollout, a manual Rollback) and
# must not be touched.
if [ "$(jq '.versions | length' <<<"${CURRENT}")" -gt 1 ] \
  && jq -e --arg old "${OLD_VERSION_ID}" --arg new "${NEW_VERSION_ID}" \
    '.versions | any(.version_id == $old) and any(.version_id == $new)' \
    <<<"${CURRENT}" >/dev/null; then
  echo "::warning::run left a live split (${SPEC}) — restoring ${OLD_VERSION_ID} at 100%"
  # Same retry + read-back as run.sh's restore_old: a cleanup that silently
  # fails leaves the split live on a run nobody is watching.
  for attempt in 1 2 3; do
    wrangler versions deploy "${OLD_VERSION_ID}@100" \
      --name "${WORKER}" -y --message "cleanup after aborted run" && break # rollback/resolve-target.sh matches this message
    echo "::warning::restore attempt ${attempt} failed"
    sleep 5
  done
  for attempt in 1 2 3; do
    sleep 5
    if wrangler deployments status --name "${WORKER}" --json \
      | jq -e --arg id "${OLD_VERSION_ID}" \
        '.versions | length == 1 and .[0].version_id == $id and .[0].percentage == 100' >/dev/null; then
      echo "Confirmed ${WORKER} is back on ${OLD_VERSION_ID} at 100%."
      exit 0
    fi
  done
  echo "::error::CLEANUP FAILED — ${WORKER} did not return to ${OLD_VERSION_ID} at 100%. Manual intervention required NOW."
  exit 1
else
  echo "Deployment (${SPEC}) is not a split this run left — leaving it untouched."
fi
