# 0002. AI-assisted development workflow

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

I'm building this app by directing an AI coding agent (Claude Code) running in a cloud environment, which writes most of the code. I want to show that this can be done **responsibly**: I treat AI output like any other contributor's code, meaning reviewed, tested and gated, not trusted blindly.

## Options considered

1. **Let the agent commit straight to `main`.** Fast, but I'd have no review point and mistakes would reach production unchecked.
2. **The agent works on feature branches, I review pull requests, CI gates every merge.** Slightly slower, with a clear audit trail.
3. **The agent proposes diffs only, and I apply them by hand.** The most control, but it defeats the purpose of exploring agent-led delivery.

## Decision

I chose option 2:

- The agent works on `feat/*` branches and opens one PR per phase or feature. I review and merge, so nothing reaches `main` without my approval.
- CI (lint, types, tests, build, dependency audit) must pass on every PR.
- Vercel builds a preview deployment per PR so I can check changes running, not just read them.
- My standing instructions to the agent live in `CLAUDE.md` (conventions, security rules, the requirement to write ADRs), so its behaviour is consistent across sessions and visible to reviewers.
- Commit messages are plain and descriptive, with no AI attribution trailers. The git author identity already shows who made each commit, and this ADR documents the process openly.

## Consequences

- Every change has a reviewable diff, a passing CI run and a preview URL.
- My role shifts from typing code to setting direction, making decisions and reviewing, which is the skill this portfolio demonstrates.
- The tests and CI checks I require set the quality bar. Weak tests would let weak AI output through, so Phase 7 adds an authorization test suite and a security review.
