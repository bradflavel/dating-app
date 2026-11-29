# 0010. Security baseline for Phase 1

- **Status:** Accepted. Amended by [0034](0034-content-security-policy.md) (script-level CSP)
- **Date:** 2026-11-22

## Context

The app will handle sensitive personal data: photos, location, sexual orientation and private messages. Security has to be built in from the first commit, not bolted on. Claiming "no security flaws" would be unrealistic. My goal is a **verifiable process** that makes flaws less likely and catches them early.

## Decision

Phase 1 sets the baseline:

- **HTTP security headers** on every response (`src/config/security-headers.ts`, unit tested and verified against the running server): framing blocked (CSP `frame-ancestors 'none'` + `X-Frame-Options`), `nosniff`, a strict referrer policy, HSTS, and a Permissions-Policy that allows only camera and geolocation from the app's own origin. `X-Powered-By` is removed.
- **Supply chain:** the lockfile is committed, CI installs with `npm ci`, GitHub Actions are pinned to full commit SHAs, CI runs with read-only permissions and without persisted credentials, `npm audit` fails the build on high/critical production advisories, and Dependabot updates both npm packages and Actions weekly.
- **Secrets:** never committed (`.env*` gitignored; `.env.example` lists names only). Real values live in Vercel environment variables.
- **Process:** every change goes through a PR with CI ([ADR 0002](0002-ai-assisted-development-workflow.md)).

**Deferred, with reasons:**

- **Script-level CSP (nonces):** in Next.js this requires dynamic rendering for every page and a list of all third-party origins (Ably, Stripe, Blob). Adding it before those exist would mean guessing, so I've scheduled it for Phase 7.
- **CodeQL static analysis:** requires GitHub Advanced Security for private repositories. I'll revisit this if I make the repository public.

## Consequences

- Common web attack classes (clickjacking, MIME confusion, downgrade attacks) are mitigated from day one.
- XSS protection for now relies on React's default escaping and on never using `dangerouslySetInnerHTML` with user content, until the full CSP lands.
