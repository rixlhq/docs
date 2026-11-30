# The version to roll back to, given `wrangler deployments list --json` as
# input and the current deployment as $current: the newest earlier version
# that served 100% and is not the one serving now.
#
# Not `wrangler rollback`'s default, which takes the newest earlier
# deployment with ANY version at 100%: after a rollout's 0% step (old@100 +
# new@0), a failed rollout's auto-rollback, or a cancelled staged rollback,
# that is the version already serving, so the rollback silently does nothing.
#
# While one version serves, the target must be a different one. Mid-ramp,
# the old version is still in the deployment and is the right target.
($current.versions | if length == 1 then .[0].version_id else "" end) as $serving
| sort_by(.created_on) | reverse
| map(select(.id != $current.id) | .versions[] | select(.percentage == 100) | .version_id)
| map(select(. != $serving))
| first // empty
