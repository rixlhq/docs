#!/usr/bin/env bash
# Prints the current deployment and the recent deployment history, so the
# log shows what the rollback started from.
#
# In: WORKER.
set -euo pipefail

wrangler deployments status --name "${WORKER}" --json \
  | jq '{id, created_on, source, versions}'
echo "---"
wrangler deployments list --name "${WORKER}" --json \
  | jq -r '.[] | "\(.created_on)  \(.id)  \(.versions | map("\(.version_id) @ \(.percentage)%") | join(", "))"'
