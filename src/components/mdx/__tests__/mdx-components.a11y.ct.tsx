import {createMemoryHistory, createRootRoute, createRouter, RouterProvider} from "@tanstack/react-router";
import type {ReactNode} from "react";
import {afterEach, describe, expect, test} from "vite-plus/test";
import {render} from "vitest-browser-react";
import {axeViolations, computedColor, contrastRatio, effectiveBackground, setTheme} from "../../../../test/a11y.ts";
import {Banner} from "../banner";
import {Callout} from "../callout";
import {Card} from "../card";
import {CodeBlock, Pre} from "../codeblock";
import {Columns} from "../columns";
import {Heading} from "../heading";

// Card renders internal links with TanStack's <Link>, which needs a router around it.
async function renderInRouter(ui: ReactNode): Promise<HTMLElement> {
  const router = createRouter({
    routeTree: createRootRoute({component: () => <main>{ui}</main>}),
    history: createMemoryHistory(),
  });
  await router.load();
  const screen = await render(<RouterProvider router={router} />);
  return screen.container;
}

afterEach(() => {
  setTheme("light");
});

test("the contrast check runs against the site CSS", async () => {
  const screen = await render(
    <main>
      <p className="text-gray-300">Too faint to read</p>
    </main>
  );

  expect(await axeViolations(screen.container)).toEqual([expect.stringMatching(/^color-contrast: /)]);
});

describe.each(["light", "dark"] as const)("%s theme", (theme) => {
  test.each(["info", "tip", "warning", "warn", "error"] as const)("Callout %s", async (type) => {
    setTheme(theme);
    const container = await renderInRouter(
      <Callout type={type} title="Before you start">
        <p>
          Read the <a href="/en/home">overview</a> and copy <code>RIXL_API_KEY</code>.
        </p>
      </Callout>
    );

    expect(await axeViolations(container)).toEqual([]);

    // axe's color-contrast rule returns no result for these tinted elements,
    // so measure the ratios directly: title/description >= 4.5:1 (WCAG 1.4.3),
    // icon >= 3:1 (WCAG 1.4.11) against the effective background.
    const banner = container.querySelector('[data-slot="banner"]') as HTMLElement;
    const title = banner.querySelector('[data-slot="banner-title"]') as HTMLElement;
    const description = banner.querySelector('[data-slot="banner-description"]') as HTMLElement;
    const icon = banner.querySelector("svg") as Element;
    const titleRatio = contrastRatio(computedColor(title), effectiveBackground(title));
    const descriptionRatio = contrastRatio(computedColor(description), effectiveBackground(description));
    const iconRatio = contrastRatio(computedColor(icon), effectiveBackground(icon));
    console.log(
      `Callout ${type} (${theme}): title ${titleRatio.toFixed(2)}, description ${descriptionRatio.toFixed(2)}, icon ${iconRatio.toFixed(2)}`
    );
    expect(titleRatio).toBeGreaterThanOrEqual(4.5);
    expect(descriptionRatio).toBeGreaterThanOrEqual(4.5);
    expect(iconRatio).toBeGreaterThanOrEqual(3);
  });

  test("Cards in Columns: internal, external, branded and plain", async () => {
    setTheme(theme);
    const container = await renderInRouter(
      <Columns cols={3}>
        <Card title="Video Component" href="/en/sdk/media-react/video" icon="video">
          Play a video.
        </Card>
        <Card title="GitHub" href="https://github.com" icon="react" brand="react">
          Source code.
        </Card>
        <Card title="General Support">Write to us.</Card>
      </Columns>
    );

    expect(await axeViolations(container)).toEqual([]);
  });

  test("Banner with its close button", async () => {
    setTheme(theme);
    const container = await renderInRouter(<Banner id="launch">New API version</Banner>);

    expect(await axeViolations(container)).toEqual([]);
  });

  test("icon-only buttons keep their design-system size", async () => {
    setTheme(theme);
    const container = await renderInRouter(<Banner id="launch">New API version</Banner>);

    const close = container.querySelector('[data-slot="button"]') as HTMLElement;
    const box = close.getBoundingClientRect();
    expect([Math.round(box.width), Math.round(box.height)]).toEqual([32, 32]);
  });

  test("Heading with its anchor and copy button", async () => {
    setTheme(theme);
    const container = await renderInRouter(
      <Heading as="h2" id="install">
        Install
      </Heading>
    );

    expect(await axeViolations(container)).toEqual([]);
  });

  test("CodeBlock with title and copy button", async () => {
    setTheme(theme);
    const container = await renderInRouter(
      <CodeBlock title="example.ts">
        <Pre>const answer = 42;</Pre>
      </CodeBlock>
    );

    expect(await axeViolations(container)).toEqual([]);
  });

  test("CodeBlock without title and floating copy button", async () => {
    setTheme(theme);
    const container = await renderInRouter(
      <CodeBlock>
        <Pre>const answer = 42;</Pre>
      </CodeBlock>
    );

    expect(await axeViolations(container)).toEqual([]);

    // The copy button is icon-only: axe's color-contrast rule only checks text,
    // so measure WCAG 1.4.11 non-text contrast on the icon's currentColor.
    const copyButton = container.querySelector("button") as HTMLElement;
    expect(contrastRatio(computedColor(copyButton), effectiveBackground(copyButton))).toBeGreaterThanOrEqual(3);
  });
});
