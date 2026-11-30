#!/usr/bin/env bash
# Self-tests boot-check.cjs on this runner. In: NODE_PATH (holds playwright).
set -euo pipefail
node "$(dirname "$0")/boot-check.selftest.cjs"
