import {execSync} from "node:child_process";

// One release name for the SDK and the inline boot-failure report, which runs
// before the bundle: the Sentry plugin reads SENTRY_RELEASE, and Vite exposes
// VITE_SENTRY_RELEASE to the app. Nothing found: both stay unset, the plugin
// detects its own and the inline report stays off, so they never differ.
const release = process.env.SENTRY_RELEASE || process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA || gitCommit();
if (release) {
  process.env.SENTRY_RELEASE = release;
  process.env.VITE_SENTRY_RELEASE = release;
}

function gitCommit(): string {
  try {
    return execSync("git rev-parse HEAD", {encoding: "utf8"}).trim();
  } catch {
    return "";
  }
}
