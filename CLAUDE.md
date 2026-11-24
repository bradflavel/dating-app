# Project rules for AI-assisted development

@AGENTS.md

This is a portfolio project: a mobile-first dating web app built mostly by an AI coding agent under human direction and review. The code matters, and so does the written reasoning behind it.

## Git conventions (mandatory)

- Branches: `main` plus `feat/<short-name>` (or `fix/<short-name>`, `chore/<short-name>`). Never put "claude" or any tool/agent name in a branch name.
- Commit messages: a plain, imperative summary line plus an optional body. **No** `Co-Authored-By`, "Generated with", session links or any other AI attribution trailers. The same applies to PR titles and descriptions.
- Every phase or feature lands on `main` through a pull request that the owner reviews and merges. Never push directly to `main`.
- PR descriptions follow `.github/pull_request_template.md`.
- Small fixes found while testing go on the current (or next) feature branch as their own commits, and are listed in that PR's description under "Also fixes". A fix only gets its own PR when production is actually broken. This keeps the number of merges on `main` down.
- Branches without database changes can be tested on their Vercel preview before merging. Branches with migrations can't, until previews get their own Neon database branch (ADR 0016).

## Decisions must be written down

- Any significant architectural, security or product decision gets an ADR in `docs/adr/` (copy `0000-template.md`, next number, add it to the index in `docs/adr/README.md`).
- If a decision is reversed, write a new ADR that supersedes the old one. Don't rewrite history.
- Keep `docs/roadmap.md` current when phases complete or scope changes.
- Write ADRs, the README and other docs in the owner's first-person voice ("I chose…", "I review…"). The owner makes the decisions. The AI agent is a tool the owner directs, not the decision-maker, so don't refer to "the owner", "we" or "our" in those docs. (This file is the exception, because it's addressed to the agent.)

## Engineering standards

- TypeScript strict mode, no `any` without a comment explaining why.
- Every authorization rule ("who can see/do this?") is enforced on the server in one place and covered by tests. Never rely on hiding UI.
- Validate all external input (requests, webhooks, uploads) at the boundary.
- Never commit secrets. Real values live in Vercel environment variables, and `.env.example` documents names only.
- Before opening a PR, all of these must pass: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Commands

- `npm run dev`: local dev server
- `npm test`: unit tests (Vitest)
- `npm run lint` / `npm run typecheck` / `npm run format`
- `npm run build`: production build
- `npm run db:generate`: create a migration after changing `src/db/schema`
- `npm run db:migrate`: apply migrations (needs `DATABASE_URL_UNPOOLED`)
- Database tests run when `TEST_DATABASE_URL` points at a Postgres + PostGIS database (CI provides one)
