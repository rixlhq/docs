import {execFileSync} from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {afterEach, beforeEach, describe, expect, it, vi} from "vite-plus/test";
import {gitLastModified, pageLastModified} from "@/lib/git-last-modified.server";

let dir: string;

function git(cwd: string, args: string[], date = "2026-01-01T00:00:00Z") {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      // A developer's global config (commit signing, hooks) must not reach the fixture repositories.
      GIT_CONFIG_GLOBAL: os.devNull,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    },
  });
}

async function commitFile(relativePath: string, date: string, text = date) {
  await fs.mkdir(path.dirname(path.join(dir, relativePath)), {recursive: true});
  await fs.writeFile(path.join(dir, relativePath), text);
  git(dir, ["add", relativePath], date);
  git(dir, ["commit", "-q", "-m", relativePath], date);
}

beforeEach(async () => {
  // A git hook exports GIT_DIR, GIT_INDEX_FILE and GIT_CONFIG_PARAMETERS; they must reach neither the fixtures nor the code under test.
  for (const name of Object.keys(process.env).filter((key) => key.startsWith("GIT_"))) vi.stubEnv(name, undefined);
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "git-last-modified-")));
  git(dir, ["init", "-q", "-b", "main"]);
  await commitFile("content/en/a.mdx", "2026-01-01T00:00:00Z");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await fs.rm(dir, {recursive: true, force: true});
});

describe("gitLastModified", () => {
  it("dates each file by the last commit that changed it", async () => {
    await commitFile("content/en/b.mdx", "2026-02-01T00:00:00Z");
    await commitFile("content/en/a.mdx", "2026-03-01T00:00:00Z");

    const lastModified = await gitLastModified(dir);

    expect([lastModified(path.join(dir, "content/en/a.mdx")), lastModified(path.join(dir, "content/en/b.mdx"))]).toEqual([
      new Date("2026-03-01T00:00:00Z"),
      new Date("2026-02-01T00:00:00Z"),
    ]);
  });

  it("dates a file changed on a merged branch by the merge, not the branch commit", async () => {
    git(dir, ["checkout", "-q", "-b", "feature"]);
    await commitFile("content/en/a.mdx", "2026-02-01T00:00:00Z");
    git(dir, ["checkout", "-q", "main"]);
    await commitFile("content/en/other.mdx", "2026-02-02T00:00:00Z");
    git(dir, ["merge", "-q", "--no-ff", "-m", "merge feature", "feature"], "2026-02-05T00:00:00Z");

    const lastModified = await gitLastModified(dir);

    expect(lastModified(path.join(dir, "content/en/a.mdx"))).toEqual(new Date("2026-02-05T00:00:00Z"));
  });

  it("resolves a path relative to the directory it was asked about", async () => {
    // fumadocs-mdx gives a page's absolutePath relative to the working directory ("content/en/a.mdx").
    expect((await gitLastModified(dir))("content/en/a.mdx")).toEqual(new Date("2026-01-01T00:00:00Z"));
  });

  it("dates a file whose name git would quote", async () => {
    await commitFile('content/en/a"b.mdx', "2026-02-01T00:00:00Z");

    expect((await gitLastModified(dir))('content/en/a"b.mdx')).toEqual(new Date("2026-02-01T00:00:00Z"));
  });

  it("dates the files of a signed commit when the user's config shows signatures", async () => {
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", path.join(dir, "key")]);
    await fs.writeFile(path.join(dir, "content/en/b.mdx"), "b");
    git(dir, ["add", "content/en/b.mdx"], "2026-02-01T00:00:00Z");
    git(
      dir,
      ["-c", "gpg.format=ssh", "-c", `user.signingkey=${path.join(dir, "key.pub")}`, "commit", "-q", "-S", "-m", "b"],
      "2026-02-01T00:00:00Z"
    );
    await commitFile("content/en/c.mdx", "2026-03-01T00:00:00Z");
    vi.stubEnv("GIT_CONFIG_COUNT", "1");
    vi.stubEnv("GIT_CONFIG_KEY_0", "log.showSignature");
    vi.stubEnv("GIT_CONFIG_VALUE_0", "true");

    const lastModified = await gitLastModified(dir);

    expect(lastModified("content/en/b.mdx")).toEqual(new Date("2026-02-01T00:00:00Z"));
  });

  it("dates a file from the root commit when the user's config hides its files", async () => {
    vi.stubEnv("GIT_CONFIG_COUNT", "1");
    vi.stubEnv("GIT_CONFIG_KEY_0", "log.showRoot");
    vi.stubEnv("GIT_CONFIG_VALUE_0", "false");

    expect((await gitLastModified(dir))("content/en/a.mdx")).toEqual(new Date("2026-01-01T00:00:00Z"));
  });

  it("has no date for a file that was never committed", async () => {
    await fs.writeFile(path.join(dir, "content/en/new.mdx"), "");

    expect((await gitLastModified(dir))(path.join(dir, "content/en/new.mdx"))).toBeUndefined();
  });

  it("has no date for an uncommitted file at a path a commit deleted", async () => {
    await commitFile("content/en/b.mdx", "2026-02-01T00:00:00Z");
    git(dir, ["rm", "-q", "content/en/b.mdx"], "2026-03-01T00:00:00Z");
    git(dir, ["commit", "-q", "-m", "delete b"], "2026-03-01T00:00:00Z");
    await fs.writeFile(path.join(dir, "content/en/b.mdx"), "");

    expect((await gitLastModified(dir))(path.join(dir, "content/en/b.mdx"))).toBeUndefined();
  });

  it("dates a renamed file by the rename, and the old path not at all", async () => {
    await commitFile("content/en/b.mdx", "2026-02-01T00:00:00Z");
    git(dir, ["mv", "content/en/b.mdx", "content/en/c.mdx"], "2026-03-01T00:00:00Z");
    git(dir, ["commit", "-q", "-m", "rename b"], "2026-03-01T00:00:00Z");

    const lastModified = await gitLastModified(dir);

    expect([lastModified("content/en/c.mdx"), lastModified("content/en/b.mdx")]).toEqual([new Date("2026-03-01T00:00:00Z"), undefined]);
  });

  it("refuses a shallow clone", async () => {
    await commitFile("content/en/b.mdx", "2026-02-01T00:00:00Z");
    const clone = path.join(dir, "shallow");
    git(dir, ["clone", "-q", "--depth", "1", `file://${dir}`, clone]);

    await expect(gitLastModified(clone)).rejects.toThrow(/fetch-depth: 0/u);
  });
});

describe("pageLastModified", () => {
  it("dates a page by the newest file it includes, however deep", async () => {
    await commitFile("content/en/legal/policy.mdx", "2026-02-01T00:00:00Z", "<include>./includes/cards.mdx</include>");
    await commitFile("content/en/legal/includes/cards.mdx", "2026-03-01T00:00:00Z", "  <include>./company.mdx</include>");
    await commitFile("content/en/legal/includes/company.mdx", "2026-04-01T00:00:00Z");

    expect(await (await pageLastModified(dir))("content/en/legal/policy.mdx")).toEqual(new Date("2026-04-01T00:00:00Z"));
  });

  it("resolves an include the way Fumadocs does: a #section suffix dropped, cwd from the working directory", async () => {
    await commitFile(
      "content/en/page.mdx",
      "2026-02-01T00:00:00Z",
      "<include>./part.mdx#intro</include>\n<include cwd>shared/snippet.ts</include>"
    );
    await commitFile("content/en/part.mdx", "2026-03-01T00:00:00Z");
    await commitFile("shared/snippet.ts", "2026-04-01T00:00:00Z");

    expect(await (await pageLastModified(dir))("content/en/page.mdx")).toEqual(new Date("2026-04-01T00:00:00Z"));
  });

  it("reads cwd only as an attribute name, not inside another attribute's value", async () => {
    await commitFile("content/en/page.mdx", "2026-02-01T00:00:00Z", '<include meta="cwd">./snippet.ts</include>');
    await commitFile("content/en/snippet.ts", "2026-03-01T00:00:00Z");
    await commitFile("snippet.ts", "2026-04-01T00:00:00Z");

    expect(await (await pageLastModified(dir))("content/en/page.mdx")).toEqual(new Date("2026-03-01T00:00:00Z"));
  });

  it("keeps its own date when its includes are older, and stops at an include cycle", async () => {
    await commitFile("content/en/b.mdx", "2026-02-01T00:00:00Z", "<include>./a.mdx</include>");
    await commitFile("content/en/a.mdx", "2026-03-01T00:00:00Z", "<include>./b.mdx</include>");

    expect(await (await pageLastModified(dir))("content/en/a.mdx")).toEqual(new Date("2026-03-01T00:00:00Z"));
  });
});
