import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, like, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { interests, likes, photos, profileInterests, profiles, users } from "@/db/schema";
import { addPhoto, photoPath } from "@/photos/data";
import { PHOTO_VARIANTS } from "@/photos/limits";
import { photoStorage } from "@/photos/storage";
import { coarsen } from "@/profile/data";
import { DRINKING_VALUES, KIDS_VALUES, SMOKING_VALUES } from "@/profile/options";
import { cleanBio } from "@/text/clean";

/**
 * The gag edition (this branch only, never merged): a tester makes "different" women who
 * are all the same friend in disguise. They're ordinary profiles rather than demo ones, so
 * cards don't say "Demo", and they only ever exist in this branch's preview database.
 */
const ID_PREFIX = "gag_";
export const MAX_GAG_PROFILES = 15;

export class GagError extends Error {}

export type GagInput = { firstName: string; age: number; km: number; bio: string };

function refuseInProduction() {
  if (process.env.VERCEL_ENV === "production") {
    throw new GagError("The gag edition never runs in production.");
  }
}

export function checkGagInput(raw: GagInput): GagInput {
  const firstName = raw.firstName.trim();
  if (!/^\p{L}[\p{L}\p{M}' .-]{0,39}$/u.test(firstName)) {
    throw new GagError("Give her a first name (letters only, up to 40).");
  }
  if (!Number.isInteger(raw.age) || raw.age < 18 || raw.age > 99) {
    throw new GagError("Her age must be between 18 and 99.");
  }
  if (!Number.isInteger(raw.km) || raw.km < 1 || raw.km > 100) {
    throw new GagError("Distance must be between 1 and 100 km.");
  }
  const bio = cleanBio(raw.bio);
  if (bio.length > 500) throw new GagError("Keep the bio under 500 characters.");
  return { firstName, age: raw.age, km: raw.km, bio };
}

const pick = <T>(items: readonly T[]): T => items[randomInt(items.length)];

function birthdateForAge(age: number): string {
  const today = new Date();
  const d = new Date(
    Date.UTC(today.getUTCFullYear() - age - 1, today.getUTCMonth(), today.getUTCDate()),
  );
  d.setUTCDate(d.getUTCDate() + 1 + randomInt(360));
  return d.toISOString().slice(0, 10);
}

/** A point `km` away from (lat, lng) in a random direction, rounded like real ones. */
function nearby(lat: number, lng: number, km: number) {
  const bearing = (randomInt(360) * Math.PI) / 180;
  const dLat = (km / 111.32) * Math.cos(bearing);
  const dLng = (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.sin(bearing);
  return { lat: coarsen(lat + dLat), lng: coarsen(lng + dLng) };
}

/**
 * Makes one disguise near the tester, with her first photo. She's open to everyone, at
 * any age and distance, shares a few of the tester's interests, and already likes them,
 * so liking her back is an instant match.
 */
export async function createGagProfile(
  testerId: string,
  input: GagInput,
  photo: Uint8Array,
): Promise<string> {
  refuseInProduction();
  const db = getDb();
  const [tester] = await db
    .select({ location: profiles.location })
    .from(profiles)
    .where(eq(profiles.userId, testerId));
  if (!tester?.location) throw new GagError("Finish your own profile (including location) first.");
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(profiles)
    .where(like(profiles.userId, `${ID_PREFIX}%`));
  if (n >= MAX_GAG_PROFILES) throw new GagError(`That's ${MAX_GAG_PROFILES} disguises already.`);

  const id = `${ID_PREFIX}${randomUUID()}`;
  const { lat, lng } = nearby(tester.location.y, tester.location.x, input.km);
  await db.insert(users).values({ id, name: input.firstName, email: `${id}@gag.invalid` });
  try {
    await db.insert(profiles).values({
      userId: id,
      firstName: input.firstName,
      birthdate: birthdateForAge(input.age),
      gender: "woman",
      interestedIn: ["woman", "man", "nonbinary"],
      bio: input.bio,
      personality: randomInt(101),
      drinking: pick(DRINKING_VALUES.filter((v) => v !== "prefer_not_to_say")),
      smoking: pick(SMOKING_VALUES.filter((v) => v !== "prefer_not_to_say")),
      kids: pick(KIDS_VALUES.filter((v) => v !== "prefer_not_to_say")),
      location: sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`,
      locationUpdatedAt: sql`now()`,
      lifestyleCompletedAt: sql`now()`,
      onboardingCompletedAt: sql`now()`,
      ageMin: 18,
      ageMax: 100,
      maxDistanceKm: 200,
    });
    const mine = (
      await db
        .select({ id: profileInterests.interestId })
        .from(profileInterests)
        .where(eq(profileInterests.userId, testerId))
    ).map((r) => r.id);
    const catalogue = (await db.select({ id: interests.id }).from(interests)).map((r) => r.id);
    const shared = mine.sort(() => Math.random() - 0.5).slice(0, 3);
    const others = catalogue
      .filter((x) => !shared.includes(x))
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    await db
      .insert(profileInterests)
      .values([...shared, ...others].map((interestId) => ({ userId: id, interestId })));
    await addPhoto(id, photo);
    await db.insert(likes).values({ likerId: id, likedId: testerId });
  } catch (error) {
    await removeGagProfile(id);
    throw error;
  }
  return id;
}

/** Adds another photo to a disguise. */
export async function addGagPhoto(id: string, photo: Uint8Array): Promise<void> {
  refuseInProduction();
  if (!id.startsWith(ID_PREFIX)) throw new GagError("That isn't one of the disguises.");
  await addPhoto(id, photo);
}

export async function listGagProfiles() {
  const db = getDb();
  const rows = await db
    .select({ id: profiles.userId, firstName: profiles.firstName, birthdate: profiles.birthdate })
    .from(profiles)
    .where(like(profiles.userId, `${ID_PREFIX}%`))
    .orderBy(asc(profiles.createdAt));
  if (rows.length === 0) return [];
  const photoRows = await db
    .select({ id: photos.id, userId: photos.userId })
    .from(photos)
    .where(
      inArray(
        photos.userId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(photos.position));
  return rows.map((r) => ({
    ...r,
    photoIds: photoRows.filter((p) => p.userId === r.id).map((p) => p.id),
  }));
}

/** Deletes a disguise, her photo files, and everything else of hers. */
export async function removeGagProfile(id: string): Promise<void> {
  if (!id.startsWith(ID_PREFIX)) throw new GagError("That isn't one of the disguises.");
  const db = getDb();
  const photoRows = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.userId, id)));
  await photoStorage()
    .delete(photoRows.flatMap((p) => PHOTO_VARIANTS.map((v) => photoPath(p.id, v))))
    .catch((error: unknown) => console.error("Couldn't delete some gag photo files", error));
  await db.delete(users).where(eq(users.id, id));
}
