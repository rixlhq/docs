// Runs boot-check.cjs against local fixtures and checks each exit code.
"use strict";
const http = require("node:http");
const {execFile} = require("node:child_process");
const path = require("node:path");

const page = (body) => `<!doctype html><title>t</title><script>window.build = "abc123def"</script>${body}`;
const routes = {
  "/healthy": [200, "text/html", page('<script type="module" src="/ok.js"></script>')],
  "/ok.js": [200, "text/javascript", "window.ready = true;"],
  "/html-script": [200, "text/html", page('<script type="module" src="/missing.js"></script>')],
  "/missing.js": [200, "text/html", page("")],
  "/html-extra": [200, "text/html", page('<script type="module" src="/ok.js"></script><link rel="stylesheet" href="/missing.css">')],
  "/missing.css": [200, "text/html", page("")],
  "/never-ready": [200, "text/html", page("<p>loading</p>")],
  "/reloads": [
    200,
    "text/html",
    page('<script>if (!sessionStorage.r) { sessionStorage.r = 1; location.reload() } else { window.ready = true }</script>'),
  ],
};

const cases = [
  ["/healthy", 0],
  ["/redirect", 0],
  ["/html-script", 1],
  ["/html-extra", 1],
  ["/never-ready", 1],
  ["/reloads", 1],
  ["/healthy", 1, "zzz999"],
];

const server = http.createServer((req, res) => {
  if (req.url === "/redirect") return res.writeHead(302, {location: "/healthy"}).end();
  const r = routes[req.url];
  if (!r) return res.writeHead(404, {"content-type": "text/plain"}).end("missing");
  res.writeHead(r[0], {"content-type": r[1], "cache-control": "no-store"}).end(r[2]);
});

const run = (url, tag = "abc123") =>
  new Promise((resolve) => {
    execFile(
      process.execPath,
      [path.join(__dirname, "boot-check.cjs"), url],
      {
        env: {
          ...process.env,
          WORKER: "selftest",
          NEW_VERSION_ID: "selftest",
          BOOT_CHECK_READY: "window.ready === true",
          BOOT_CHECK_TIMEOUT_MS: "4000",
          BOOT_CHECK_BUILD_ID: "window.build",
          TAG: tag,
          BOOT_CHECK_RETRIES: "1",
          BOOT_CHECK_RETRY_MS: "100",
        },
      },
      (err, stdout) => resolve({code: err ? err.code : 0, out: stdout.trim()})
    );
  });

server.listen(0, "127.0.0.1", async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  let failures = 0;
  for (const [p, want, tag] of cases) {
    const {code, out} = await run(base + p, tag);
    const ok = code === want;
    if (!ok) failures++;
    console.log(`${ok ? "ok  " : "FAIL"} ${p}${tag ? ` (TAG ${tag})` : ""}: want exit ${want}, got ${code}${ok ? "" : `\n${out}`}`);
  }
  server.close();
  if (failures) console.log(`::error::boot check self-test: ${failures} case(s) wrong — the browser check cannot be trusted on this runner`);
  process.exit(failures ? 1 : 0);
});
