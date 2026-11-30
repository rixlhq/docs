#!/usr/bin/env bash
# The version tag to roll out: the version-tag input, else the pushed
# commit's 12-char sha (what cf:upload tags each version with).
#
# In: VERSION_TAG, GITHUB_SHA, WORKER. Out (GITHUB_ENV): TAG.
set -euo pipefail

TAG="${VERSION_TAG}"
[ -z "${TAG}" ] && TAG="$(echo "${GITHUB_SHA}" | cut -c1-12)"
echo "TAG=${TAG}" >> "${GITHUB_ENV}"
echo "Rolling out ${WORKER} version tagged ${TAG}"
