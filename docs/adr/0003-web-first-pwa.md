# 0003. Mobile-first web app (PWA) before native apps

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Dating apps are used mainly on phones. The ideal would be native iOS and Android apps, but the project is built entirely in the cloud without a local machine, and it needs to be easy for reviewers to try.

## Options considered

1. **Native apps (Swift/Kotlin, or React Native/Expo).** The best mobile experience. But iOS builds need Apple tooling and developer accounts, app-store review slows iteration, and reviewers must install something before they can try it.
2. **Responsive web app only.** Instant access from a link, but it feels less like an app.
3. **Progressive Web App (PWA).** One web codebase, installable to the home screen, runs full-screen, and can receive push notifications (supported on iOS 16.4+ for installed web apps).

## Decision

Build a mobile-first PWA with Next.js. Design every screen for phone widths first and treat desktop as an enhancement.

## Consequences

- Anyone can try it from a URL, and every pull request gets its own preview link.
- Some native features are weaker: iOS web push requires installing to the home screen first, and background location and deep OS integration aren't available.
- If native apps are wanted later, the web app can be wrapped with Capacitor, or the backend reused by a React Native client. The server-side API design should stay client-agnostic so that remains possible.
