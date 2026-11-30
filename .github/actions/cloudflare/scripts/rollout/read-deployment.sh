#!/usr/bin/env bash
# The version serving now becomes the "old" version the rollout splits away
# from. Every assumption below fails closed: a read error stops the run
# rather than being mistaken for "no deployment" (which would deploy the new
# version straight to 100%), and a live split stops it too — after a stuck
# rollout there is no safe way to guess which side is the good one.
#
# In: WORKER, FIRST_DEPLOY ("true" lets a Worker with no deployment through —
#     its rollout is just the new version at 100%; without it an empty or
#     unreadable deployment fails the run).
# Out (GITHUB_ENV): OLD_VERSION_ID (empty on a first deploy) and OLD_TAG, its
#     commit tag (the Sentry gate compares the two releases).
set -euo pipefail

CURRENT=$(wrangler deployments status --name "${WORKER}" --json) || {
  # A failed status read only means "no deployment" when the deployments
  # list confirms the Worker was never deployed — otherwise it is a plain
  # API/auth error and first-deploy: true must not launder it into a
  # straight-to-100% deploy.
  if [ "${FIRST_DEPLOY:-}" = "true" ] \
    && [ "$(wrangler deployments list --name "${WORKER}" --json 2>/dev/null | jq 'length' 2>/dev/null)" = "0" ]; then
    CURRENT='{"versions":[]}'
  else
    echo "::error::cannot read ${WORKER}'s deployment — refusing to guess. If this Worker has never been deployed, rerun with first-deploy: true."
    exit 1
  fi
}

COUNT=$(jq '.versions | length' <<<"${CURRENT}")
if [ "${COUNT}" -gt 1 ]; then
  echo "::error::${WORKER} is mid-split: $(jq -r '[.versions[] | "\(.version_id)@\(.percentage)"] | join(" ")' <<<"${CURRENT}")"
  echo "::error::a previous rollout did not finish — finish or roll it back before starting a new one."
  exit 1
fi

OLD_VERSION_ID=$(jq -r '.versions[0].version_id // empty' <<<"${CURRENT}")
if [ -z "${OLD_VERSION_ID}" ] && [ "${FIRST_DEPLOY:-}" != "true" ]; then
  echo "::error::${WORKER} has no current deployment — refusing to treat that as a first deploy without first-deploy: true."
  exit 1
fi

OLD_TAG=""
if [ -n "${OLD_VERSION_ID}" ]; then
  # `versions view`, not `versions list`: the list holds only the 10 newest
  # uploads, and the serving version can be older.
  OLD_TAG=$(wrangler versions view "${OLD_VERSION_ID}" --name "${WORKER}" --json \
    | jq -r '.annotations["workers/tag"] // empty')
fi
echo "OLD_VERSION_ID=${OLD_VERSION_ID}" >> "${GITHUB_ENV}"
echo "OLD_TAG=${OLD_TAG}" >> "${GITHUB_ENV}"
if [ -n "${OLD_VERSION_ID}" ]; then
  echo "Current serving version: ${OLD_VERSION_ID} (tag ${OLD_TAG:-none})"
else
  echo "No current deployment — this will be the first deploy."
fi
