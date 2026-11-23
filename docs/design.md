# Design

**Figma file:** [Dating App — Design System & Screens](https://www.figma.com/design/ADF8c1hEpO9cORy3xAFiiX)

Why the design looks the way it does: [ADR 0011](adr/0011-design-system.md).

## What's in Figma

**Design System page**

- **Variables:** 33 primitive colours, 23 semantic colours, 12 spacing and 6 radius tokens. Each semantic variable carries its CSS name as code syntax.
- **Styles:** 12 text styles (Fraunces display and Plus Jakarta Sans UI) and 3 elevation shadows.
- **Icons:** 32 Lucide icon components.
- **Components:** Button (4 variants × 2 sizes), Action button (Pass / Like / Super like / Rewind), Chip (Default / Selected / Locked), Input, Avatar, Status bar, Tab bar, Top bar, Match row, Message bubble, Settings row and Profile card.

**Screens page**

| #   | Screen                    | Status                                 |
| --- | ------------------------- | -------------------------------------- |
| 01  | Welcome / sign in         | Done                                   |
| 02  | Onboarding: About you     | Done                                   |
| 03  | Onboarding: Photos        | Not started (Figma edit limit reached) |
| 04  | Discover (swipe)          | Not started                            |
| 05  | Profile detail            | Not started                            |
| 06  | Filters (free + premium)  | Not started                            |
| 07  | It's a match              | Not started                            |
| 08  | Likes you (premium)       | Not started                            |
| 09  | Chats list                | Not started                            |
| 10  | Chat + block/report sheet | Not started                            |
| 11  | Premium paywall           | Not started                            |
| 12  | My profile / settings     | Not started                            |

Every component needed for the remaining screens already exists.

## Code ↔ Figma mapping

| Figma                                                    | Code                                                                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `color/bg/*`, `color/text/*`, `color/border/*` variables | `--color-*` in `src/app/globals.css` (Tailwind utilities such as `bg-canvas`, `text-fg-muted`), values in `src/design/tokens.ts` |
| `space/<px>`                                             | `--space-<px>`. Tailwind's 4px scale lines up (`p-4` = 16px)                                                                     |
| `radius/*`                                               | `--radius-*` (`rounded-md`, `rounded-xl`, …)                                                                                     |
| Text styles (`Display/L`, `Body/M`, …)                   | `text-display-l`, `text-body-m`, … plus `font-display` / `font-sans`                                                             |
| `Elevation/1–3`                                          | `shadow-elevation-1` … `shadow-elevation-3`                                                                                      |
| `Icon/<name>` components                                 | `lucide-react` icons of the same name                                                                                            |

## Known gaps (Figma behind code)

Figma's Starter plan blocked further automated edits partway through Phase 2. These code-side fixes still need applying in Figma:

- `sand/500` → `#786E67` (tertiary text contrast fix)
- New `color/text/on-premium` variable (`sand/900`), used for Premium button text
- Dark mode exists in code only (Starter plan allows one mode per collection)
