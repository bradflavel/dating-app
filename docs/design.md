# Design

**Figma file:** [Dating App — Design System & Screens](https://www.figma.com/design/ADF8c1hEpO9cORy3xAFiiX)

Why the design looks the way it does: [ADR 0011](adr/0011-design-system.md).

## What's in Figma

**Cover:** project summary and the three design principles.

**Design System page**

- **Variables:** 33 primitive colours, 24 semantic colours with **Light and Dark modes**, 12 spacing and 6 radius tokens. Each semantic variable carries its CSS name as code syntax.
- **Styles:** 12 text styles (Fraunces display and Plus Jakarta Sans UI) and 3 elevation shadows.
- **Icons:** 32 Lucide icon components.
- **Components:** Button (4 variants × 2 sizes), Action button (Pass / Like / Super like / Rewind), Chip (Default / Selected / Locked), Input, Avatar, Status bar, Tab bar, Top bar, Match row, Message bubble, Settings row and Profile card.
- Colour swatches and a type specimen, so the page doubles as documentation.

**Screens page:** 13 mobile screens (390 × 844), all built from component instances and bound to variables.

| #   | Screen                | Notes                                                                                  |
| --- | --------------------- | -------------------------------------------------------------------------------------- |
| 01  | Welcome               | Google sign-in first ([ADR 0006](adr/0006-authentication-better-auth.md)); 18+ notice  |
| 02  | Onboarding: About you | Only first name and age are shown publicly                                             |
| 03  | Onboarding: Photos    | Minimum two photos; tip about the main photo                                           |
| 04  | Discover              | Profile card + Rewind / Pass / Like / Super like (Rewind and Super like are premium)   |
| 05  | Profile detail        | Facts, bio, interests, what they're looking for                                        |
| 06  | Filters               | Free filters (distance, age, gender); advanced filters shown as locked premium chips   |
| 07  | It's a match          |                                                                                        |
| 08  | Likes                 | Blurred for free users, with copy stating that everyone here still appears in Discover |
| 09  | Chats                 | New matches row + conversations                                                        |
| 10  | Chat                  | Safety button always visible in the header                                             |
| 11  | Safety options        | Unmatch / Block / Report, with an emergency-services note                              |
| 12  | Premium               | Benefits list, plans, honest renewal and test-mode copy                                |
| 13  | My profile            | Completion meter, premium promo, settings                                              |
| —   | Dark mode previews    | Discover, Chats and Chat with the Color collection switched to Dark                    |

Profile photos are gradient placeholders on layers named `Photo`, so they can be swapped for real or generated images without changing any layouts.

## Code ↔ Figma mapping

| Figma                                                    | Code                                                                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `color/bg/*`, `color/text/*`, `color/border/*` variables | `--color-*` in `src/app/globals.css` (Tailwind utilities such as `bg-canvas`, `text-fg-muted`), values in `src/design/tokens.ts` |
| Light / Dark variable modes                              | Default values and `prefers-color-scheme: dark` overrides in `globals.css`                                                       |
| `space/<px>`                                             | `--space-<px>`. Tailwind's 4px scale lines up (`p-4` = 16px)                                                                     |
| `radius/*`                                               | `--radius-*` (`rounded-md`, `rounded-xl`, …)                                                                                     |
| Text styles (`Display/L`, `Body/M`, …)                   | `text-display-l`, `text-body-m`, … plus `font-display` / `font-sans`                                                             |
| `Elevation/1–3`                                          | `shadow-elevation-1` … `shadow-elevation-3`                                                                                      |
| `Icon/<name>` components                                 | `lucide-react` icons of the same name                                                                                            |

`src/design/tokens.ts` is the source of truth in code. `src/design/tokens.test.ts` fails if `globals.css` drifts from it or if any text colour pair drops below WCAG AA contrast.
