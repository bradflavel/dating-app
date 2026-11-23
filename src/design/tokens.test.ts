import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { colors, type ColorToken } from "./tokens";

const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");

/** Extracts `--color-*` declarations from a block of CSS. */
function colorVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [, name, value] of block.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[name] = value.toUpperCase();
  }
  return vars;
}

const lightBlock = css.match(/@theme\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const darkBlock = css.match(/prefers-color-scheme:\s*dark\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const light = colorVars(lightBlock);
const dark = colorVars(darkBlock);
const tokenNames = Object.keys(colors) as ColorToken[];

/** WCAG 2.x relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("design tokens", () => {
  it.each(tokenNames)("--color-%s matches tokens.ts in light and dark mode", (name) => {
    expect(light[name], `light --color-${name}`).toBe(colors[name].light);
    expect(dark[name], `dark --color-${name}`).toBe(colors[name].dark);
  });

  it("defines no colours in CSS that are missing from tokens.ts", () => {
    expect(Object.keys(light).sort()).toEqual([...tokenNames].sort());
    expect(Object.keys(dark).sort()).toEqual([...tokenNames].sort());
  });

  // WCAG AA: 4.5:1 for normal text. Checked for every mode and background text appears on.
  const textPairs: [ColorToken, ColorToken][] = [
    ["fg", "canvas"],
    ["fg", "surface"],
    ["fg-muted", "canvas"],
    ["fg-muted", "surface"],
    ["fg-subtle", "canvas"],
    ["fg-subtle", "surface"],
    ["fg-subtle", "subtle"],
    ["fg-brand", "canvas"],
    ["fg-premium", "canvas"],
    ["fg-danger", "canvas"],
    ["fg-success", "canvas"],
    ["fg-success", "surface"],
    ["fg-success", "success-subtle"],
    ["on-brand", "brand"],
    ["on-premium", "premium"],
    ["fg-inverse", "inverse"],
  ];
  it.each(textPairs)("%s on %s meets WCAG AA (4.5:1) in both modes", (fg, bg) => {
    for (const mode of ["light", "dark"] as const) {
      const ratio = contrast(colors[fg][mode], colors[bg][mode]);
      expect(ratio, `${fg} on ${bg} (${mode}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
