// Loads each URL in headless Chromium on the new version; exits 1 if the app
// doesn't start. Env: WORKER, NEW_VERSION_ID, TAG, BOOT_CHECK_READY,
// BOOT_CHECK_BUILD_ID (must start with TAG), BOOT_CHECK_TIMEOUT_MS,
// BOOT_CHECK_RETRIES, BOOT_CHECK_RETRY_MS. Args: URLs.
"use strict";
const {chromium} = require("playwright");

const override = `${process.env.WORKER}="${process.env.NEW_VERSION_ID}"`;
const ready = process.env.BOOT_CHECK_READY || "";
const timeout = Number(process.env.BOOT_CHECK_TIMEOUT_MS || 20000);
const buildIdExpr = process.env.BOOT_CHECK_BUILD_ID || "";
const tag = process.env.TAG || "";
const retries = Number(process.env.BOOT_CHECK_RETRIES || 3);
const retryMs = Number(process.env.BOOT_CHECK_RETRY_MS || 10000);

async function check(browser, url) {
  const host = new URL(url).host;
  const problems = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  let documents = 0;

  await page.route("**/*", (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (/(^|\.)sentry\.io$/.test(u.hostname)) return route.abort();
    if (u.host !== host) return route.continue();
    return route.continue({headers: {...req.headers(), "cloudflare-workers-version-overrides": override}});
  });
  // Count documents, not framenavigated (pushState) or load (missed on reload).
  page.on("request", (req) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame() && !req.redirectedFrom()) documents++;
  });
  page.on("response", async (res) => {
    const req = res.request();
    if (new URL(res.url()).host !== host) return;
    if (!["script", "stylesheet"].includes(req.resourceType())) return;
    const type = res.headers()["content-type"] || "";
    if (res.status() >= 400) problems.push(`${res.url()} returned ${res.status()}`);
    else if (type.startsWith("text/html")) problems.push(`${res.url()} is HTML, not a ${req.resourceType()}`);
  });
  page.on("console", (m) => {
    if (m.type() === "error" && /Failed to load module script|Failed to fetch dynamically imported module/.test(m.text())) {
      problems.push(`console: ${m.text().slice(0, 200)}`);
    }
  });
  page.on("pageerror", (e) => problems.push(`uncaught: ${String(e.message || e).slice(0, 200)}`));

  try {
    await page.goto(url, {waitUntil: "load", timeout});
    if (ready) await page.waitForFunction(ready, null, {timeout});
    else await page.waitForTimeout(2000);
  } catch (e) {
    problems.push(ready ? `app did not boot within ${timeout}ms (${ready} never became true)` : `page did not load: ${e.message}`);
  }
  if (documents > 1) problems.push(`page reloaded itself ${documents - 1} time(s) while starting`);
  let stale = null;
  if (buildIdExpr && problems.length === 0) {
    const id = String(await page.evaluate(buildIdExpr).catch(() => "") || "");
    if (!tag || !id.startsWith(tag)) stale = id || "(none)";
  }
  await context.close();
  return {problems, stale};
}

// Edges can ignore the override right after a deploy; retry only that.
async function checkFresh(browser, url) {
  for (let attempt = 0; ; attempt++) {
    const {problems, stale} = await check(browser, url);
    if (problems.length || stale === null) return problems;
    if (attempt >= retries) {
      return [`page ran build ${stale}, not ${tag || "(TAG unset)"} — the version override was not applied, so the new version was never tested`];
    }
    console.log(`boot ${url}: served build ${stale}, not ${tag} — retrying in ${retryMs}ms`);
    await new Promise((r) => setTimeout(r, retryMs));
  }
}

(async () => {
  const urls = process.argv.slice(2);
  const browser = await chromium.launch();
  let failed = false;
  for (const url of urls) {
    const problems = await checkFresh(browser, url);
    if (problems.length === 0) {
      console.log(`boot ok: ${url}`);
      continue;
    }
    failed = true;
    for (const p of [...new Set(problems)].slice(0, 10)) console.log(`::error::boot ${url}: ${p}`);
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.log(`::error::boot check crashed: ${e.message}`);
  process.exit(1);
});
