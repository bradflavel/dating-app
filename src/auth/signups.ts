import "server-only";

/**
 * Who may create a new account (ADR 0041), from SIGNUP_ALLOWED_EMAILS, a comma-separated
 * list set in Vercel. Matching ignores case and spaces. With the variable unset or empty,
 * nobody new can sign up. People who already have an account are unaffected.
 */
export function signupAllowed(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowed = (process.env.SIGNUP_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
