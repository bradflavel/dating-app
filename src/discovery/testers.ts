import "server-only";

/**
 * People allowed to create and see demo profiles (ADR 0020), from DEMO_TESTER_EMAILS, a
 * comma-separated list set in Vercel. Everyone else never sees a demo profile, and with
 * the variable unset nobody does.
 */
export function isDemoTester(email: string | null | undefined): boolean {
  if (!email) return false;
  const testers = (process.env.DEMO_TESTER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return testers.includes(email.trim().toLowerCase());
}
