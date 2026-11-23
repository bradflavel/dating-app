# 0003. Mobile-first web app (PWA) before native apps

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Dating apps are used mainly on phones. Ideally I'd ship native iOS and Android apps, but I'm building entirely in the cloud without a local machine, and I want the app to be easy for reviewers to try.

## Options considered

1. **Native apps (Swift/Kotlin, or React Native/Expo).** The best mobile experience. But iOS builds need Apple tooling and developer accounts, app-store review slows iteration, and reviewers must install something before they can try it.
2. **Responsive web app only.** Instant access from a link, but it feels less like an app.
3. **Progressive Web App (PWA).** One web codebase, installable to the home screen, runs full-screen, and can receive push notifications (supported on iOS 16.4+ for installed web apps).

## Decision

I'm building a mobile-first PWA with Next.js. Every screen is designed for phone widths first, and desktop is treated as an enhancement.

## Consequences

- Anyone can try it from a URL, and every pull request gets its own preview link.
- Some native features are weaker: iOS web push requires installing to the home screen first, and background location and deep OS integration aren't available.
- If I want native apps later, I can wrap the web app with Capacitor or reuse the backend from a React Native client. I'll keep the server-side API client-agnostic so that remains possible.
