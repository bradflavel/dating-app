import "server-only";
import { createHmac } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { consents, interests, photos, profileInterests, profiles } from "@/db/schema";
import { pruneFilters } from "@/discovery/filter-sql";
import type { AboutInput, LifestyleInput, LocationInput } from "./validation";

/**
 * Profile data access (ADR 0015, ADR 0018). Every function takes the user id from the
 * server-side session (never from the client), so callers can only touch their own
 * profile. Validation happens before these are called (src/profile/validation.ts), but
 * the privacy rules (consent, coarse location) are enforced here regardless.
 */

/** Version of the consent wording shown to the user; recorded with each consent. */
export const VALUES_CONSENT_POLICY_VERSION = "2026-11-28";

export const ONBOARDING_STEPS = ["about", "photos", "interests", "lifestyle", "location"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export class ProfileNotStartedError extends Error {
  constructor() {
    super("Profile not started: complete the 'about you' step first");
  }
}

export class UnknownInterestError extends Error {
  constructor() {
    super("One or more interests don't exist");
  }
}

export async function getProfile(userId: string) {
  const db = getDb();
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  if (!profile) return null;
  const rows = await db
    .select({ id: profileInterests.interestId })
    .from(profileInterests)
    .where(eq(profileInterests.userId, userId));
  return { ...profile, interestIds: rows.map((r) => r.id) };
}

export async function listInterests() {
  return getDb().select().from(interests).orderBy(asc(interests.category), asc(interests.label));
}

/** A finished profile can correct its birthday once, within this many days of joining. */
export const BIRTHDAY_FIX_DAYS = 7;

export class BirthdateLockedError extends Error {
  constructor() {
    super("Your birthday can't be changed any more.");
  }
}

/**
 * Whether someone can still change their birthday, and until when. Anyone can while
 * signing up. After that, one correction is allowed in the first week, so a typo can be
 * fixed but nobody can keep changing their age to appear in other searches.
 */
export function birthdayChange(
  p: { onboardingCompletedAt: Date | null; birthdateChangedAt: Date | null },
  now: Date = new Date(),
): { allowed: boolean; until: Date | null } {
  if (!p.onboardingCompletedAt) return { allowed: true, until: null };
  if (p.birthdateChangedAt) return { allowed: false, until: null };
  const until = new Date(p.onboardingCompletedAt.getTime() + BIRTHDAY_FIX_DAYS * 86_400_000);
  return { allowed: now < until, until };
}

export async function saveAbout(userId: string, input: AboutInput): Promise<void> {
  const values = {
    firstName: input.firstName,
    birthdate: input.birthdate,
    gender: input.gender,
    interestedIn: input.openTo,
    ...(input.genderDetails === undefined ? {} : { genderDetails: input.genderDetails }),
    ...(input.bio === undefined ? {} : { bio: input.bio }),
  };
  await getDb().transaction(async (tx) => {
    // Locked, so two corrections at once can't both get through.
    const [current] = await tx
      .select({
        birthdate: profiles.birthdate,
        onboardingCompletedAt: profiles.onboardingCompletedAt,
        birthdateChangedAt: profiles.birthdateChangedAt,
      })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    const changingBirthday = current && current.birthdate !== values.birthdate;
    if (changingBirthday && !birthdayChange(current).allowed) throw new BirthdateLockedError();
    await tx
      .insert(profiles)
      .values({ userId, ...values })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: {
          ...values,
          ...(changingBirthday && current.onboardingCompletedAt
            ? { birthdateChangedAt: sql`now()` }
            : {}),
          // "I'm open to" here is a preference (ADR 0037): a search gender you're no longer
          // open to is dropped, so your search never reaches outside it.
          searchGenders: sql`case when ${profiles.searchGenders} <@ ${sql.param(values.interestedIn)}::gender[]
            then ${profiles.searchGenders} end`,
        },
      });
  });
}

export async function saveInterests(userId: string, interestIds: number[]): Promise<void> {
  await getDb().transaction(async (tx) => {
    const [profile] = await tx
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.userId, userId));
    if (!profile) throw new ProfileNotStartedError();

    const known = await tx
      .select({ id: interests.id })
      .from(interests)
      .where(inArray(interests.id, interestIds));
    if (known.length !== interestIds.length) throw new UnknownInterestError();

    await tx.delete(profileInterests).where(eq(profileInterests.userId, userId));
    await tx
      .insert(profileInterests)
      .values(interestIds.map((interestId) => ({ userId, interestId })));
    // Interest filters can only use your own interests (ADR 0021).
    await pruneFilters(tx, userId);
  });
}

/** The user's current consent to store religion and politics (latest log entry wins). */
export async function hasValuesConsent(userId: string): Promise<boolean> {
  const [latest] = await getDb()
    .select({ granted: consents.granted })
    .from(consents)
    .where(and(eq(consents.userId, userId), eq(consents.kind, "sensitive_values")))
    .orderBy(desc(consents.createdAt), desc(consents.id))
    .limit(1);
  return latest?.granted ?? false;
}

export async function saveLifestyle(userId: string, input: LifestyleInput): Promise<void> {
  await getDb().transaction(async (tx) => {
    const [profile] = await tx
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!profile) throw new ProfileNotStartedError();

    const [latest] = await tx
      .select({ granted: consents.granted })
      .from(consents)
      .where(and(eq(consents.userId, userId), eq(consents.kind, "sensitive_values")))
      .orderBy(desc(consents.createdAt), desc(consents.id))
      .limit(1);
    const hadConsent = latest?.granted ?? false;

    // Record every change of mind, so there's evidence of when consent was given or withdrawn.
    if (input.valuesConsent !== hadConsent) {
      await tx.insert(consents).values({
        userId,
        kind: "sensitive_values",
        granted: input.valuesConsent,
        policyVersion: VALUES_CONSENT_POLICY_VERSION,
      });
    }

    // Without consent, special category data is never stored, whatever was submitted.
    const consented = input.valuesConsent;
    await tx
      .update(profiles)
      .set({
        personality: input.personality,
        drinking: input.drinking,
        smoking: input.smoking,
        kids: input.kids,
        bodyType: input.bodyType,
        heightCm: input.heightCm,
        religion: consented ? input.religion : null,
        politics: consented ? input.politics : null,
        showValuesOnProfile: consented && input.showValuesOnProfile,
        lifestyleCompletedAt: sql`coalesce(${profiles.lifestyleCompletedAt}, now())`,
      })
      .where(eq(profiles.userId, userId));
    // You can only filter on what you've answered, so a cleared answer or withdrawn
    // consent also removes the matching filter (ADR 0021).
    await pruneFilters(tx, userId);
  });
}

/**
 * Rounds to 2 decimal places (about 1.1 km of latitude), so a stored position is never
 * more precise than that (ADR 0018). On its own this doesn't stop trilateration; see
 * privateOffset below and the limit on location changes (ADR 0031).
 */
export function coarsen(coordinate: number): number {
  return Math.round(coordinate * 100) / 100;
}

/**
 * A fixed, private shift of 400–1,000 m in a direction unique to each person (ADR 0031).
 * Rounding alone still let someone trace a person's ~1 km cell by measuring from many
 * faked positions. With this shift, everything they could measure is about a point up to
 * a kilometre from the real one, and because it never changes, measuring more doesn't
 * average it away. It's derived from a server secret, so nobody can work it backwards.
 */
export function privateOffset(userId: string): { north: number; east: number } {
  const secret = process.env.BETTER_AUTH_SECRET ?? "local-development-only";
  const digest = createHmac("sha256", secret).update(`location:${userId}`).digest();
  const angle = (digest.readUInt32BE(0) / 2 ** 32) * 2 * Math.PI;
  const metres = 400 + (digest.readUInt32BE(4) / 2 ** 32) * 600;
  return { north: metres * Math.cos(angle), east: metres * Math.sin(angle) };
}

const METRES_PER_DEGREE = 111_320;

/** Applies someone's private offset, then rounds to the ~1 km grid (ADR 0018, ADR 0031). */
export function storedPosition(userId: string, latitude: number, longitude: number) {
  const { north, east } = privateOffset(userId);
  const lat = Math.max(-90, Math.min(90, latitude + north / METRES_PER_DEGREE));
  const cos = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  let lng = longitude + east / (METRES_PER_DEGREE * cos);
  if (lng > 180) lng -= 360;
  if (lng < -180) lng += 360;
  return { lat: coarsen(lat), lng: coarsen(lng) };
}

export async function saveLocation(userId: string, input: LocationInput): Promise<void> {
  const { lat, lng } = storedPosition(userId, input.latitude, input.longitude);
  const updated = await getDb()
    .update(profiles)
    .set({
      location: sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`,
      locationUpdatedAt: sql`now()`,
      onboardingCompletedAt: sql`coalesce(${profiles.onboardingCompletedAt}, now())`,
    })
    .where(eq(profiles.userId, userId))
    .returning({ userId: profiles.userId });
  if (updated.length === 0) throw new ProfileNotStartedError();
}

/** The first onboarding step the user hasn't finished, or null when onboarding is done. */
export async function nextOnboardingStep(userId: string): Promise<OnboardingStep | null> {
  const profile = await getProfile(userId);
  if (!profile) return "about";
  const [{ photoCount }] = await getDb()
    .select({ photoCount: sql<number>`count(*)::int` })
    .from(photos)
    .where(eq(photos.userId, userId));
  if (photoCount === 0) return "photos";
  if (profile.interestIds.length === 0) return "interests";
  if (!profile.lifestyleCompletedAt) return "lifestyle";
  if (!profile.location) return "location";
  return null;
}
