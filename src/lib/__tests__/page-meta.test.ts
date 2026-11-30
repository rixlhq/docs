import {describe, expect, it} from "vite-plus/test";
import {getPageMeta, humanizeOperationName} from "@/lib/page-meta";

describe("getPageMeta", () => {
  it("names the home page for the docs site, not Rixl itself", () => {
    expect(getPageMeta({slugs: ["home"], title: "Home"})).toMatchObject({
      title: "Rixl Developer Documentation",
      socialTitle: "Rixl Developer Documentation",
    });
  });

  it("suffixes a guide page with the docs site name", () => {
    expect(getPageMeta({slugs: ["home", "billing", "overview"], title: "Billing Overview", description: "d"})).toEqual({
      title: "Billing Overview - Rixl Docs",
      socialTitle: "Billing Overview",
      description: "d",
    });
  });

  it("titles an API page by readable name and route", () => {
    const meta = getPageMeta({
      slugs: ["api", "content", "posts", "get-posts-v1-feeds-feed_id"],
      title: "ListPosts",
      operation: {method: "get", path: "/posts/v1/feeds/{feed_id}"},
    });
    expect(meta).toEqual({
      title: "List posts (GET /posts/v1/feeds/{feed_id}) - Rixl API",
      socialTitle: "List posts (GET /posts/v1/feeds/{feed_id})",
      description: "List posts: GET /posts/v1/feeds/{feed_id} in the Rixl API reference.",
    });
  });

  it("gives API operations that share a summary distinct titles", () => {
    const a = getPageMeta({slugs: ["api", "a"], title: "ListPosts", operation: {method: "GET", path: "/posts/v1/feeds/{feed_id}"}});
    const b = getPageMeta({
      slugs: ["api", "b"],
      title: "ListPosts",
      operation: {method: "GET", path: "/posts/v1/projects/{project_id}/feeds/{feed_id}/posts"},
    });
    expect(a.title).not.toBe(b.title);
  });

  it("keeps the spec description of an API page when it has one", () => {
    expect(
      getPageMeta({slugs: ["api", "a"], title: "GetPost", description: "Fetch one post.", operation: {method: "GET", path: "/p"}})
        .description
    ).toBe("Fetch one post.");
  });
});

describe("humanizeOperationName", () => {
  it.each([
    ["GetDashboardStats", "Get dashboard stats"],
    ["ListPosts", "List posts"],
    ["GetTOTPStatus", "Get TOTP status"],
    ["CreateAPIKey", "Create API key"],
    ["UpdateVideoChapters", "Update video chapters"],
    ["Get", "Get"],
  ])("%s → %s", (input, expected) => {
    expect(humanizeOperationName(input)).toBe(expected);
  });

  it("leaves a name that isn't PascalCase as it is", () => {
    expect(humanizeOperationName("List posts")).toBe("List posts");
    expect(humanizeOperationName("")).toBe("");
  });
});
