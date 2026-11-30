#!/usr/bin/env bash
# Prints what the rollback will do. Changes nothing.
#
# In: WORKER, CURRENT_SPEC, TARGET, TARGET_TAG, DRY_RUN.
set -euo pipefail

echo "::group::Rollback plan for ${WORKER}"
echo "current : ${CURRENT_SPEC}"
echo "target  : ${TARGET} (tag ${TARGET_TAG:-none})"
echo "steps   : ${TARGET}@100"
echo "dry run : ${DRY_RUN}"
echo "::endgroup::"
if [ "${DRY_RUN}" = "true" ]; then
  echo "Dry run — no traffic changes."
fi
