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

/**
 * Resolves any computed CSS colour (rgb, oklch, color-mix, …) to sRGB
 * bytes by painting it through a 1×1 canvas, so the browser does the
 * colour-space conversion. Throws on anything that can't be resolved.
 */
function resolveColor(value: string): [number, number, number, number] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d canvas context unavailable");
  const sentinel = "rgb(1, 2, 3)";
  ctx.fillStyle = sentinel;
  ctx.fillStyle = value;
  if (ctx.fillStyle === sentinel) throw new Error(`unresolvable CSS colour: ${value}`);
  ctx.fillRect(0, 0, 1, 1);
  const {data} = ctx.getImageData(0, 0, 1, 1);
  return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, (data[3] ?? 0) / 255];
}

/** The element's computed text colour as sRGB bytes (the icon uses it through `currentColor`). */
export function computedColor(element: Element): [number, number, number] {
  const [r, g, b] = resolveColor(getComputedStyle(element).color);
  return [r, g, b];
}

/** WCAG contrast ratio between two sRGB colors, 1–21. */
export function contrastRatio(foreground: [number, number, number], background: [number, number, number]): number {
  const [l1, l2] = [relativeLuminance(foreground), relativeLuminance(background)];
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** The page's real backdrop: the painted background of <html>, then <body>, else white. */
function pageBackdrop(): [number, number, number] {
  for (const el of [document.documentElement, document.body]) {
    const [r, g, b, a] = resolveColor(getComputedStyle(el).backgroundColor);
    if (a > 0) return [r, g, b];
  }
  return [255, 255, 255];
}

/**
 * The effective background behind `element`: every ancestor `background-color`
 * layer alpha-composited nearest-first over the page's real backdrop.
 */
export function effectiveBackground(element: Element): [number, number, number] {
  let [cr, cg, cb, coverage] = [0, 0, 0, 0];
  let node: Element | null = element;
  while (node && coverage < 1) {
    const [lr, lg, lb, la] = resolveColor(getComputedStyle(node).backgroundColor);
    if (la > 0) {
      const w = la * (1 - coverage);
      cr += lr * w;
      cg += lg * w;
      cb += lb * w;
      coverage += w;
    }
    node = node.parentElement;
  }
  const [br, bg, bb] = pageBackdrop();
  const rest = 1 - coverage;
  return [cr + br * rest, cg + bg * rest, cb + bb * rest];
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
