import axe from "axe-core";

// WCAG 2.2 A and AA, the level the European Accessibility Act and most procurement rules require.
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Runs axe on `element` and returns one line per violating node, so a failing
 * `toEqual([])` shows which rule broke on which element.
 */
export async function axeViolations(element: Element): Promise<string[]> {
  const {violations} = await axe.run(element, {runOnly: {type: "tag", values: WCAG_AA}});
  return violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id}: ${node.target.join(" > ")}`));
}

function channelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

function parseRgb(value: string): [number, number, number, number] {
  const [r = 0, g = 0, b = 0, a = 1] = value.match(/[\d.]+/g)?.map(Number) ?? [];
  return [r, g, b, a];
}

/** WCAG contrast ratio between two sRGB colors, 1–21. */
export function contrastRatio(foreground: [number, number, number], background: [number, number, number]): number {
  const [l1, l2] = [relativeLuminance(foreground), relativeLuminance(background)];
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * The effective background behind `element`: every ancestor `background-color`
 * layer alpha-composited nearest-first over opaque white.
 */
export function effectiveBackground(element: Element): [number, number, number] {
  let [cr, cg, cb, coverage] = [0, 0, 0, 0];
  let node: Element | null = element;
  while (node && coverage < 1) {
    const [lr, lg, lb, la] = parseRgb(getComputedStyle(node).backgroundColor);
    if (la > 0) {
      const w = la * (1 - coverage);
      cr += lr * w;
      cg += lg * w;
      cb += lb * w;
      coverage += w;
    }
    node = node.parentElement;
  }
  // The page backdrop under the transparent remainder is white.
  const rest = 1 - coverage;
  return [cr + 255 * rest, cg + 255 * rest, cb + 255 * rest];
}

/** Switches the page between the light and dark theme, the way next-themes does on the site. */
export function setTheme(theme: "light" | "dark"): void {
  // Mirrors `theme={{attribute: ["class", "data-theme"]}}` in the docs
  // provider: Fumadocs reads the `dark` class, @rixl/ui reads `data-theme`.
  // Toggling only the class would leave rixl components on their light
  // tokens over a dark page, failing contrast checks that pass on the site.
  document.documentElement.classList.toggle("dark", theme === "dark");
  if (theme === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
}
