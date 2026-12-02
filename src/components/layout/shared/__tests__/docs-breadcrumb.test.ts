import {describe, expect, it} from "vite-plus/test";
import {buildCrumbs} from "../docs-breadcrumb";

const item = (name: string, url: string) => ({name, url});

describe("buildCrumbs", () => {
  it("puts Home and SDK before an English SDK page", () => {
    const crumbs = buildCrumbs({
      pathname: "/sdk/media-react/video-component/basic-usage",
      lang: "en",
      rootName: "Media React",
      categoryUrl: "/sdk/media-react",
      items: [item("Video usage", "/sdk/media-react/video-component/basic-usage")],
    });

    expect(crumbs.map((crumb) => crumb.url)).toEqual(["/home", "/sdk", "/sdk/media-react", "/sdk/media-react/video-component/basic-usage"]);
  });

  it("adds no Home crumb inside the English home section", () => {
    const crumbs = buildCrumbs({
      pathname: "/home/getting-started/overview",
      lang: "en",
      rootName: "Home",
      items: [item("Introduction", "/home/getting-started/overview")],
    });

    expect(crumbs.map((crumb) => crumb.url)).toEqual(["/home/getting-started/overview"]);
  });
});
