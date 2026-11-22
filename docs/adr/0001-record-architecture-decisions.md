# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

This project is a portfolio piece. Its purpose is to show engineering judgement: why each choice was made, what was traded away, and how risks were handled. Most of the code is written by an AI agent, so the reasoning has to be explicit and reviewable, not locked in someone's head or a chat transcript.

## Options considered

1. **No formal record.** Fastest, but the reasoning is lost and the portfolio loses most of its value.
2. **A single long design document.** Easy to start, but it goes stale and makes it hard to see when and why something changed.
3. **Architecture Decision Records (ADRs).** Short, numbered, immutable files, one per decision. A reversal is recorded as a new ADR.

## Decision

Use ADRs in `docs/adr/`, following `0000-template.md`. Significant architectural, security and product decisions each get one. The AI agent is instructed (via `CLAUDE.md`) to write ADRs as part of its work, and the owner reviews them in the pull request alongside the code.

## Consequences

- Reviewers and interviewers can trace any part of the system back to a reasoned decision.
- A little extra writing per decision. Kept proportionate: small choices go in PR descriptions instead.
- Superseded decisions stay visible, which shows how the design evolved.
