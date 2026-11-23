/**
 * Design tokens, mirroring the Figma variables in "Dating App — Design System & Screens".
 *
 * Each semantic colour maps to a Figma variable (`figma`) and a CSS custom property
 * `--color-<name>` defined in src/app/globals.css. A unit test checks that the CSS
 * matches these values, so design and code can't silently drift apart.
 *
 * Figma's Starter plan allows one mode per collection, so the dark palette lives
 * only here and in CSS (see docs/adr/0011-design-system.md).
 */

export const palette = {
  rose: {
    50: "#FFF1F3",
    100: "#FFE0E5",
    200: "#FFC2CC",
    400: "#FB6F84",
    500: "#F43F5E",
    600: "#E11D48",
    700: "#BE123C",
    900: "#4C0519",
  },
  sand: {
    0: "#FFFFFF",
    25: "#FCFAF8",
    50: "#F7F4F1",
    100: "#EFEAE5",
    200: "#E2DBD4",
    300: "#CBC2B9",
    400: "#A79D94",
    500: "#786E67",
    600: "#6B625C",
    700: "#4A433E",
    800: "#2E2926",
    900: "#1C1917",
    950: "#121010",
  },
  amber: { 100: "#FEF3C7", 400: "#FBBF24", 500: "#F59E0B", 700: "#B45309", 900: "#451A03" },
  green: { 100: "#DCFCE7", 500: "#16A34A", 900: "#052E16" },
  red: { 100: "#FEE2E2", 400: "#F87171", 600: "#DC2626", 900: "#450A0A" },
} as const;

const { rose, sand, amber, green, red } = palette;

type SemanticColor = { figma: string; light: string; dark: string };

export const colors = {
  // Backgrounds
  canvas: { figma: "color/bg/canvas", light: sand[25], dark: sand[950] },
  surface: { figma: "color/bg/surface", light: sand[0], dark: sand[900] },
  subtle: { figma: "color/bg/subtle", light: sand[50], dark: sand[800] },
  muted: { figma: "color/bg/muted", light: sand[100], dark: sand[700] },
  brand: { figma: "color/bg/brand", light: rose[600], dark: rose[600] },
  "brand-subtle": { figma: "color/bg/brand-subtle", light: rose[50], dark: rose[900] },
  inverse: { figma: "color/bg/inverse", light: sand[900], dark: sand[50] },
  premium: { figma: "color/bg/premium", light: amber[500], dark: amber[400] },
  "premium-subtle": { figma: "color/bg/premium-subtle", light: amber[100], dark: amber[900] },
  "success-subtle": { figma: "color/bg/success-subtle", light: green[100], dark: green[900] },
  "danger-subtle": { figma: "color/bg/danger-subtle", light: red[100], dark: red[900] },
  // Text and icons
  fg: { figma: "color/text/primary", light: sand[900], dark: sand[50] },
  "fg-muted": { figma: "color/text/secondary", light: sand[600], dark: sand[300] },
  "fg-subtle": { figma: "color/text/tertiary", light: sand[500], dark: sand[400] },
  "on-brand": { figma: "color/text/on-brand", light: sand[0], dark: sand[0] },
  // Amber is light in both modes, so text on it stays dark. Not yet in Figma (see ADR 0011).
  "on-premium": { figma: "color/text/on-premium", light: sand[900], dark: sand[900] },
  "fg-brand": { figma: "color/text/brand", light: rose[600], dark: rose[400] },
  "fg-inverse": { figma: "color/text/inverse", light: sand[0], dark: sand[900] },
  "fg-premium": { figma: "color/text/premium", light: amber[700], dark: amber[400] },
  "fg-success": { figma: "color/text/success", light: green[500], dark: green[500] },
  "fg-danger": { figma: "color/text/danger", light: red[600], dark: red[400] },
  // Borders
  border: { figma: "color/border/default", light: sand[200], dark: sand[700] },
  "border-strong": { figma: "color/border/strong", light: sand[300], dark: sand[600] },
  "border-brand": { figma: "color/border/brand", light: rose[600], dark: rose[400] },
} as const satisfies Record<string, SemanticColor>;

export type ColorToken = keyof typeof colors;
