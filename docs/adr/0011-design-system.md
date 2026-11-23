# 0011. Design system: warm, respectful visual identity with tokens shared between Figma and code

- **Status:** Accepted
- **Date:** 2026-11-23

## Context

Before building screens in code I wanted a small design system: colours, type, spacing, icons and components. That way every screen is consistent and the code has a single source of truth. The visual identity also has to support the product position from [ADR 0009](0009-payments-and-fair-monetisation.md): respectful and trustworthy, not a slot machine. And it needs to be accessible from the start.

The design lives in Figma: [Dating App — Design System & Screens](https://www.figma.com/design/ADF8c1hEpO9cORy3xAFiiX). I'm on Figma's free Starter plan, which turned out to shape several decisions.

## Options considered

**Visual direction**

1. **The genre default:** saturated red/orange gradients and flame imagery. Instantly recognisable as "dating app", but it's exactly the attention-maximising aesthetic I'm positioning against.
2. **Stark monochrome** (black and white with a single accent). Calm and premium, but it can feel cold for a product about warmth and connection.
3. **Warm and editorial:** a rose primary on warm "sand" neutrals, a serif display face for warmth and personality, and a clean sans-serif for interface text.

**Where tokens live**

1. **Hard-code values in components.** Fast now, painful later, and design and code drift apart.
2. **Figma variables only.** Designers are happy, but there's nothing enforcing them in code.
3. **Figma variables with matching CSS custom properties, plus a test that keeps code honest.** Each Figma variable records its CSS name as code syntax (e.g. `color/bg/brand` → `var(--color-brand)`).

## Decision

I chose the **warm, editorial direction** with **tokens mirrored between Figma and code**:

- **Colour:** rose-600 (`#E11D48`) as the brand colour, warm sand neutrals, and **amber reserved exclusively for premium features**. Anything amber costs money, so paid features are always visually obvious and never disguised as core functionality. That follows from the fair-monetisation policy.
- **Type:** **Fraunces** (serif) for display headings, **Plus Jakarta Sans** for everything else. Both are open-source Google Fonts, loaded via `next/font` (self-hosted at build time, no runtime request to Google).
- **Icons:** **Lucide**. The Figma icon components are imported from the same `lucide-static` SVGs that `lucide-react` renders in code, so they match exactly.
- **Semantic tokens:** components only reference semantic names (`canvas`, `surface`, `fg-muted`, `brand`, …), never raw palette values. That is what makes dark mode and future re-theming a token change rather than a rewrite.
- **Source of truth in code:** `src/design/tokens.ts`. `src/design/tokens.test.ts` fails CI if `globals.css` drifts from it, and checks **WCAG AA contrast (4.5:1)** for every text/background pair in both light and dark mode.

## Consequences

- **Accessibility checks found real problems before any screen shipped.** The automated contrast test caught three failures in my first palette:
  - Tertiary text (`#8A8079`, 3.7:1) was darkened to `#786E67` (4.8:1).
  - The dark-mode primary button (white on rose-500, 3.7:1) now uses rose-600 (4.7:1).
  - The premium button in dark mode put light text on amber (1.5:1), so I added an `on-premium` token that stays dark in both modes.
- **Figma Starter plan limits:**
  - Only **one mode per variable collection**, so **dark mode exists only in code** (`tokens.ts` + CSS). Figma shows light mode only.
  - Only **3 pages per file**: Cover, Design System, Screens.
  - A **cap on automated (MCP) edits** stopped the screen designs partway through. See `docs/design.md` for what's done and what remains.
- **Figma is behind code on three fixes** (the tertiary colour, the `on-premium` token and the Premium button text). I'll apply them in Figma once edits are possible again. Until then, `tokens.ts` is authoritative.
- Two web fonts add some page weight. Mitigated by `next/font` subsetting and only loading Fraunces at the two weights used (600, 700).
