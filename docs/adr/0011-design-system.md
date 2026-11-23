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

- **Accessibility checks found real problems before any screen shipped.** The automated contrast test caught four failures in my palette:
  - Tertiary text (`#8A8079`, 3.7:1) was darkened to `#786E67` (4.8:1).
  - The dark-mode primary button (white on rose-500, 3.7:1) now uses rose-600 (4.7:1).
  - The premium button in dark mode put light text on amber (1.5:1), so I added an `on-premium` token that stays dark in both modes.
  - Success text in light mode (`#16A34A`, 3.2:1) was darkened to `#15803D` (4.8:1). This one slipped through at first because success text wasn't in the test's list of pairs, so I added it. The lesson: the test is only as good as its coverage.
- **Tooling cost was a real constraint.** I started on Figma's free Starter plan, which allows one mode per variable collection, 3 pages per file and 20 automated (MCP) tool calls a month. The monthly cap ran out partway through the screens. I weighed finishing the screens in code against one month of Figma Professional (200 calls a day). I chose to pay for a month, because polished screens are part of what this portfolio shows and the subscription is useful for my other projects too. With Professional, the dark palette was added to Figma as a second variable mode, so Figma and code now match. The file still uses 3 pages (Cover, Design System, Screens), which turned out to be enough.
- **The three contrast fixes were applied in code first, then in Figma** once edits were possible again. `tokens.ts` remains the source of truth, and the test is what catches drift.
- Two web fonts add some page weight. Mitigated by `next/font` subsetting and only loading Fraunces at the two weights used (600, 700).
