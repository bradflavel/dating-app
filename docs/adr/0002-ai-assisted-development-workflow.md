# 0002. AI-assisted development workflow

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

The app is built almost entirely by an AI coding agent (Claude Code) running in a cloud environment, directed by the project owner. The project aims to show that this can be done **responsibly**: AI output is treated like any other contributor's code, meaning reviewed, tested and gated, not trusted blindly.

## Options considered

1. **Let the agent commit straight to `main`.** Fast, but there's no review point and mistakes reach production unchecked.
2. **Agent works on feature branches, owner reviews pull requests, CI gates every merge.** Slightly slower, with a clear audit trail.
3. **Agent proposes diffs only, and a human applies them.** The most control, but it defeats the purpose of exploring agent-led delivery.

## Decision

Option 2:

- The agent works on `feat/*` branches and opens one PR per phase or feature. The owner reviews and merges, so nothing reaches `main` without human approval.
- CI (lint, types, tests, build, dependency audit) must pass on every PR.
- Vercel builds a preview deployment per PR so changes are checked running, not just read.
- The agent's standing instructions live in `CLAUDE.md` (conventions, security rules, the requirement to write ADRs), so behaviour is consistent across sessions and visible to reviewers.
- Commit messages are plain and descriptive, with no AI attribution trailers. The git author identity already shows who made each commit, and this ADR documents the process openly.

## Consequences

- Every change has a reviewable diff, a passing CI run and a preview URL.
- The owner's role shifts from typing code to setting direction, making decisions and reviewing, which is the skill this portfolio demonstrates.
- The quality bar is set by the tests and CI checks. Weak tests would let weak AI output through, so Phase 7 adds an authorization test suite and a security review.
