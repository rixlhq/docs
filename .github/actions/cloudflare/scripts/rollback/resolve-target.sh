#!/usr/bin/env bash
# Works out what the rollback starts from and where it goes.
#
# In:  WORKER, VERSION_ID (empty = pick-target.jq decides).
# Out (GITHUB_ENV):
#   CURRENT_SPEC   the deployment as found, "id@pct ..."
#   TARGET         the version to restore at 100%
#   TARGET_TAG     the commit TARGET was built from (cf:upload's tag)
set -euo pipefail

CURRENT=$(wrangler deployments status --name "${WORKER}" --json)
CURRENT_SPEC=$(jq -r '.versions | map("\(.version_id)@\(.percentage)") | join(" ")' <<<"${CURRENT}")
CURRENT_COUNT=$(jq '.versions | length' <<<"${CURRENT}")

# When the serving version was itself put back by a restore, "the version
# before the one serving" is the wrong pick: after a cancelled rollout's
# cleanup (rollout/restore-on-abort.sh, which runs before this job) or the
# rollout's own rollback or rejection (rollout/run.sh restore_old), it skips
# the good old version for the release before it; after a manual rollback
# (rollback/run.sh), it rolls forward to the version just rolled away from.
# Stop and ask for the version instead. The tests read these messages from
# those scripts, so rewording one there fails them.
MESSAGE=$(jq -r '.annotations["workers/message"] // empty' <<<"${CURRENT}")
case "${MESSAGE}" in
  "cleanup after aborted run" | "rollback "* | "rejected "* | "manual rollback to "*) RESTORED=true ;;
  *) RESTORED=false ;;
esac
if [ -z "${VERSION_ID}" ] && [ "${CURRENT_COUNT}" = "1" ] && [ "${RESTORED}" = true ]; then
  SERVING="${CURRENT_SPEC%@*}"
  # Newest first, each version once: what an operator can pass as version-id.
  # The one at 100% in the deployment before this restore is marked: after a
  # manual rollback it is the release just rolled away from.
  OLDER=$(wrangler deployments list --name "${WORKER}" --json | jq -r --arg serving "${SERVING}" '
    sort_by(.created_on) | reverse
    | [.[1].versions[]? | select(.percentage == 100) | .version_id] as $before
    | reduce (.[] | .created_on as $at | .versions[] | select(.percentage == 100 and .version_id != $serving) | {id: .version_id, at: $at}) as $v
        ([]; if any(.[]; .id == $v.id) then . else . + [$v] end)
    | .[:3]
    | map("\(.id) (\(.at)\(if (.id | IN($before[])) then ", the version this restore moved away from" else "" end))")
    | join(", ")')
  echo "::error::Nothing changed: traffic is already back on ${SERVING}, put there by \"${MESSAGE}\". If that was the goal, you are done. To go further back, rerun with version-id set to one of: ${OLDER:-none found in the recent deployments}."
  exit 1
fi

TARGET="${VERSION_ID}"
if [ -z "${TARGET}" ]; then
  TARGET=$(wrangler deployments list --name "${WORKER}" --json \
    | jq -r --argjson current "${CURRENT}" -f "$(dirname "$0")/pick-target.jq")
  if [ -z "${TARGET}" ]; then
    echo "::error::No earlier version served 100% in the recent deployments — pass an explicit version-id."
    exit 1
  fi
fi

if [ "${CURRENT_COUNT}" = "1" ] && [ "${CURRENT_SPEC}" = "${TARGET}@100" ]; then
  echo "::error::${TARGET} is already serving 100% — nothing to roll back."
  exit 1
fi

TARGET_TAG=$(wrangler versions view "${TARGET}" --name "${WORKER}" --json \
  | jq -r '.annotations["workers/tag"] // empty')

{
  echo "CURRENT_SPEC=${CURRENT_SPEC}"
  echo "TARGET=${TARGET}"
  echo "TARGET_TAG=${TARGET_TAG}"
} >> "${GITHUB_ENV}"
