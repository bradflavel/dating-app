/**
 * Decides whether a Vercel build should apply database migrations (ADR 0016).
 *
 * Production builds always migrate. Preview builds only migrate when each preview has
 * its own Neon database branch (signalled by PREVIEW_DATABASE_BRANCHING=true). Otherwise
 * previews share the production database, and an unmerged PR must never change
 * production's schema.
 *
 * Kept free of Node/Next imports so the deploy script can run it directly on Node 26.
 */
export type MigrationDecision = { run: boolean; reason: string };

export function deployMigrationDecision(
  env: Record<string, string | undefined>,
): MigrationDecision {
  const target = env.VERCEL_ENV;
  if (target === "production") {
    return { run: true, reason: "production deployment" };
  }
  if (target === "preview") {
    return env.PREVIEW_DATABASE_BRANCHING === "true"
      ? { run: true, reason: "preview deployment with its own database branch" }
      : {
          run: false,
          reason:
            "preview deployments share the production database. Set PREVIEW_DATABASE_BRANCHING=true once each preview gets its own Neon branch",
        };
  }
  return { run: false, reason: `not a Vercel deployment (VERCEL_ENV=${target ?? "unset"})` };
}
