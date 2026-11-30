#!/usr/bin/env bash
# Restores TARGET at 100%.
#
# In: WORKER, TARGET.
set -euo pipefail

wrangler versions deploy "${TARGET}@100" \
  --name "${WORKER}" -y --message "manual rollback to ${TARGET}"
echo "Rolled ${WORKER} back to ${TARGET}."
