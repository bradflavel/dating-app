/**
 * Who can moderate (ADR 0024): the emails in MODERATOR_EMAILS, a comma-separated list set
 * in Vercel. With it unset nobody can.
 */
export function isModerator(email: string | null | undefined): boolean {
  if (!email) return false;
  const moderators = (process.env.MODERATOR_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return moderators.includes(email.trim().toLowerCase());
}
