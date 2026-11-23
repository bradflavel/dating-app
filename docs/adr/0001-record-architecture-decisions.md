# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

This project is a portfolio piece. Its purpose is to show my engineering judgement: why I made each choice, what I traded away, and how I handled risks. Most of the code is written by an AI agent I direct, so my reasoning has to be explicit and reviewable, not locked in my head or a chat transcript.

## Options considered

1. **No formal record.** Fastest, but the reasoning gets lost and the portfolio loses most of its value.
2. **A single long design document.** Easy to start, but it goes stale and makes it hard to see when and why something changed.
3. **Architecture Decision Records (ADRs).** Short, numbered, immutable files, one per decision. A reversal is recorded as a new ADR.

## Decision

I use ADRs in `docs/adr/`, following `0000-template.md`. Significant architectural, security and product decisions each get one. I've instructed the AI agent (via `CLAUDE.md`) to draft an ADR whenever I make a significant decision, and I review and edit them in the pull request alongside the code.

## Consequences

- Reviewers and interviewers can trace any part of the system back to a reasoned decision.
- A little extra writing per decision. I keep it proportionate: small choices go in PR descriptions instead.
- Superseded decisions stay visible, which shows how the design evolved.
