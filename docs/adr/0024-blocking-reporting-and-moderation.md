# 0024. Blocking, unmatching, reporting and moderation

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

Phase 5b adds the safety tools [ADR 0009](0009-payments-and-fair-monetisation.md) promised would never be paid: block and report. It also adds unmatching and a way to act on reports. [ADR 0014](0014-closure-instead-of-ghosting.md) said block and report bypass the closure rules, and [ADR 0023](0023-messaging-between-matches.md) kept messages per pair so a report can still see what was said.

The questions were what a block actually hides, who can be reported, what a report keeps, and who decides what happens next.

## Options considered

**What a block hides**

1. Hide only the chat. Simple, but the blocked person can still see the profile and photos, which defeats the point.
2. **Hide both people from each other everywhere, whoever blocked.** This goes in the one visibility rule from [ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md), so Discover, profiles, photos and chat all follow it.

**Who can be reported**

1. Only current matches, or only people you can currently see. A harasser could then avoid a report by unmatching or blocking straight after the abuse, which is a known pattern.
2. **Anyone you can see, anyone you've exchanged messages with (however it ended), and anyone you've blocked.** Anyone else can't be acted on, so the tools can't be used to probe whether an account exists.

**What a report keeps**

1. A pointer to the conversation. The evidence disappears if either person deletes their account.
2. **A copy of the reported profile and the last 200 messages, stored with the report**, which doesn't reference either account.

**Who moderates**

1. Better Auth's admin plugin: roles, bans and user management. It adds a large set of admin endpoints (impersonation, creating users, setting passwords) that this app doesn't need.
2. **An allowlist of moderator emails in an environment variable**, like the demo testers, with my own small suspension table and a sign-in hook.

## Decision

- **A block (either way) hides both people from each other everywhere:** Discover, profile pages, photos, the chat list and messaging, even if they were matched. It also ends the match and removes both likes. Messages are kept for reports. The blocked person isn't told; to them it looks the same as no longer fitting each other's filters. People can unblock from the Safety page, which makes them visible again but doesn't bring back the match.
- **Unmatching** ends the match for both people and removes both likes, and counts as a pass, so they leave your Discover list. Messages are kept. Neither person is told why. ADR 0014's closure messages (5c) are the kinder default; unmatching is for when that isn't wanted.
- **Reporting also blocks**, so the reporter never has to see the person again. Reasons are a fixed list (fake or scam, inappropriate content, harassment, possibly under 18, something that happened in person, something else). "Something else" needs a short description. A second report about the same person while one is open just blocks. People can send 10 reports a day.
- **Ended chats stay reportable.** The Safety page lists people you've blocked and chats that ended (unmatched or blocked by either side), each with a Report button. An ended chat's page now says "This chat has ended" for any chat you can't open, so it doesn't reveal whether you were unmatched, blocked or never matched.
- **Reports and suspensions don't reference accounts.** They survive the reported person deleting their account, and a suspension is checked by user id and by email, so the same Google account can't come back as a new user.
- **Moderators are listed in `MODERATOR_EMAILS`.** `requireModerator` is the one check for every moderation page and action; anyone else gets a not-found page. The queue shows each open report with the reason, details, the profile copy, the chat copy, and how many times the person has been reported. Moderators can also see the photos of anyone who has been reported, through the normal photo access rule.
- **Suspension is reversible.** It signs the person out everywhere, refuses new sessions (a Better Auth hook before each session is created), hides them from everyone through the visibility rule and closes their open reports. Their data is kept, so a mistake can be undone with "Lift".

## Consequences

- One rule still decides who sees whom. Blocks and suspensions were added in the same place as everything else, and the integration tests fail if that check is removed.
- Keeping reports after an account is deleted means I hold some data about people who have left. That's justified for safety, but it needs a retention limit (for example, deleting resolved reports after a year) before real users. It's on the roadmap.
- Report copies hold photo ids, not the photos. If the reported person deletes their account, the moderator still has the text but not the images.
- There's no appeal flow or email to suspended people yet; the sign-in page just says the account is suspended. A real service would need both, plus a way for moderators to see decisions they've made.
- Moderation is a single queue with no assignment, which is fine for one moderator. Several moderators would need claiming, so two don't act on the same report.
- Being blocked is invisible by design, but someone determined could notice that a person vanished. That trade-off is the same in every dating app, and telling them would be worse.
