import "@tanstack/react-start/server-only";
import {execFile} from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import {promisify} from "node:util";

const run = promisify(execFile);
const COMMIT_PREFIX = "commit:";
// The full log is about 180 KB today; leave room for years of history.
const MAX_LOG_BYTES = 64 * 1024 * 1024;
type LastModified = (file: string) => Date | undefined;
const cache = new Map<string, Promise<LastModified>>();

async function git(cwd: string, args: string[]) {
  const {stdout} = await run("git", args, {cwd, maxBuffer: MAX_LOG_BYTES});
  return stdout.trim();
}

function parseLog(log: string, root: string) {
  const dates = new Map<string, Date>();
  let date: Date | undefined;
  // -z ends each field with NUL, and the file list after the format line starts with a newline.
  for (const field of log.split("\0")) {
    const line = field.replace(/^\n/u, "");
    if (line.startsWith(COMMIT_PREFIX)) date = new Date(line.slice(COMMIT_PREFIX.length));
    else if (line && date) {
      const file = path.join(root, line);
      if (!dates.has(file)) dates.set(file, date);
    }
  }
  return dates;
}

async function readDates(cwd: string) {
  // A shallow clone's oldest commit lists every file, which would date every older page to it.
  if ((await git(cwd, ["rev-parse", "--is-shallow-repository"])) === "true") {
    throw new Error("Sitemap dates need the full git history: this clone is shallow (check out with fetch-depth: 0).");
  }
  const root = await git(cwd, ["rev-parse", "--show-toplevel"]);
  // First parent and committer date: when the change landed on the built branch, not when its branch commit was written.
  // Flags override user config: log.showSignature prints verification text into the output, log.showRoot=false hides the root commit's files.
  const log = await git(cwd, [
    "log",
    "-z",
    "--first-parent",
    "--root",
    "--no-show-signature",
    `--format=${COMMIT_PREFIX}%cI`,
    "--name-only",
  ]);
  const dates = parseLog(log, root);
  // The log also lists deleted paths, which would date a new, uncommitted file at such a path; only files in HEAD get a date.
  const tracked = new Set(
    (await git(cwd, ["ls-tree", "-r", "-z", "--full-tree", "--name-only", "HEAD"])).split("\0").map((file) => path.join(root, file))
  );
  return (file: string) => {
    const absolute = path.resolve(cwd, file);
    return tracked.has(absolute) ? dates.get(absolute) : undefined;
  };
}

/** Looks up when a committed file last changed, by its absolute path or its path relative to `cwd`. */
export function gitLastModified(cwd: string) {
  const cached = cache.get(cwd);
  if (cached) return cached;
  const dates = readDates(cwd);
  cache.set(cwd, dates);
  return dates;
}

// Fumadocs' remark-include: `<include>` text is a path from the including file, or from the working directory with `cwd`.
const INCLUDE_TAG = /<include(?<attributes>\s[^>]*)?>(?<specifier>[^<]+)<\/include>/gu;
const MARKDOWN_EXTENSIONS = new Set([".md", ".mdx"]);

function includeTarget(file: string, cwd: string, {attributes = "", specifier = ""}: Record<string, string | undefined> = {}) {
  const target = specifier.trim().replace(/#[^#]*$/u, "");
  const names = attributes.replace(/"[^"]*"|'[^']*'|\{[^}]*\}/gu, "");
  return path.resolve(/(?:^|\s)cwd(?=[\s=]|$)/u.test(names) ? cwd : path.dirname(file), target);
}

async function collectIncludes(file: string, cwd: string, files: Set<string>): Promise<void> {
  if (files.has(file)) return;
  files.add(file);
  if (!MARKDOWN_EXTENSIONS.has(path.extname(file))) return;
  const text = await fs.readFile(file, "utf8");
  const targets = [...text.matchAll(INCLUDE_TAG)].map(({groups}) => includeTarget(file, cwd, groups));
  await Promise.all(targets.map((target) => collectIncludes(target, cwd, files)));
}

/** Looks up when a page last changed: the newest date of its file and every file it `<include>`s, at any depth. */
export async function pageLastModified(cwd: string) {
  const lastModified = await gitLastModified(cwd);
  return async (file: string) => {
    const files = new Set<string>();
    await collectIncludes(path.resolve(cwd, file), cwd, files);
    const dates = [...files].map(lastModified).filter((date) => date !== undefined);
    return dates.length ? new Date(Math.max(...dates.map(Number))) : undefined;
  };
}
