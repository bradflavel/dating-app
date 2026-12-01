import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, like, or, sql, type AnyColumn } from "drizzle-orm";
import { hasPremium } from "@/premium/data";
import { getDb } from "@/db/client";
import {
  busyExtensions,
  interests,
  likes,
  messages,
  photos,
  profileInterests,
  profiles,
  users,
} from "@/db/schema";
import { listDiscover, type Viewer } from "@/discovery/data";
import { DISTANCE_STEPS_KM, type DistanceKm } from "@/discovery/options";
import { addPhoto, photoPath } from "@/photos/data";
import { PHOTO_VARIANTS } from "@/photos/limits";
import { photoStorage } from "@/photos/storage";
import { coarsen } from "@/profile/data";
import {
  BODY_TYPE_VALUES,
  DRINKING_VALUES,
  GENDER_VALUES,
  KIDS_VALUES,
  SMOKING_VALUES,
  type Gender,
  type GenderDetail,
} from "@/profile/options";
import { ageOn } from "@/profile/validation";
import {
  addCrowdBatch,
  CROWD_BATCH,
  CROWD_POOL_SIZE,
  countCrowd,
  crowdPoolFiles,
  gradientPng,
  MAX_CROWD,
  removeCrowd,
} from "./crowd";

/**
 * Fake profiles for trying Discover on a real deployment (ADR 0020). They're flagged
 * `isDemo`, which the Discover rule hides from everyone except testers, and they have no
 * login (no account or session rows), so nobody can sign in as one. Photos are generated
 * colour gradients: no faces, nothing that could be mistaken for a real person.
 */

export const DEMO_BATCH = 30;
/** Share of demo people who have already liked the tester (so matches can be tried). */
export const DEMO_LIKES_TESTER = 0.35;
/** Per tester, so each tester can have a full set around their own location. */
export const MAX_DEMO_PROFILES = 90;
const ID_PREFIX = "demo_";

const NAMES: Record<Gender, string[]> = {
  woman: [
    "Maya",
    "Priya",
    "Aroha",
    "Sophie",
    "Mei",
    "Isla",
    "Hana",
    "Olivia",
    "Ana",
    "Zara",
    "Ruby",
    "Leilani",
    "Amira",
    "Grace",
    "Tui",
    "Chloe",
    "Nadia",
    "Emma",
  ],
  man: [
    "Liam",
    "Tama",
    "Noah",
    "Arjun",
    "Kai",
    "Mateo",
    "Oliver",
    "Wiremu",
    "Ethan",
    "Hiro",
    "Sam",
    "Ben",
    "Rawiri",
    "Leo",
    "Omar",
    "Jack",
    "Finn",
    "Jordan",
  ],
  nonbinary: ["Alex", "Riley", "Sky", "Quinn", "Rowan", "Jesse"],
};

/** Sample bios, so demo profiles show what a bio looks like. Some are left without one. */
const BIOS = [
  "Weekends are for long walks, flat whites and finding the best dumplings in town.",
  "Nurse by day, terrible but enthusiastic pub quiz player by night.",
  "Recently moved here and still working out which beach is my beach. Recommendations welcome.",
  "I make a very good lasagne and a very bad first impression. Give it a second go.",
  "Into climbing, sci-fi and dogs (mine is called Pickle).\n\nLooking for someone to try new restaurants with.",
  "Teacher. Gardener. Owner of too many houseplants.",
  "Happiest on a mountain bike trail or a sunny deck with friends.",
  "Ask me about the time I got lost in Tokyo for six hours. It was worth it.",
  "Early riser, coffee snob, occasional runner. Looking for something real.",
  "Big reader, small talk hater. Tell me what you're reading.",
];

/** Some demo profiles add a gender detail, so the profile line can be seen (ADR 0038). */
const DETAILS_FOR: Record<Gender, GenderDetail[]> = {
  woman: ["trans_woman", "transgender"],
  man: ["trans_man", "transgender"],
  nonbinary: ["genderqueer", "genderfluid", "agender"],
};

const pick = <T>(items: readonly T[]): T => items[randomInt(items.length)];
const chance = (p: number) => randomInt(1000) < p * 1000;
const between = (min: number, max: number) => min + randomInt(max - min + 1);
const clampAge = (n: number) => Math.min(100, Math.max(18, n));

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A point `km` away from (lat, lng) in a random direction, rounded like real ones. */
function nearby(lat: number, lng: number, km: number) {
  const bearing = (randomInt(360) * Math.PI) / 180;
  const dLat = (km / 111.32) * Math.cos(bearing);
  const dLng = (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.sin(bearing);
  return { lat: coarsen(lat + dLat), lng: coarsen(lng + dLng) };
}

function birthdateForAge(age: number): string {
  const today = new Date();
  const d = new Date(
    Date.UTC(today.getUTCFullYear() - age - 1, today.getUTCMonth(), today.getUTCDate()),
  );
  d.setUTCDate(d.getUTCDate() + between(1, 360));
  return d.toISOString().slice(0, 10);
}

const gradientPhoto = () => gradientPng(randomInt(360), 900, 1200);

type Tester = {
  gender: Gender;
  interestedIn: Gender[];
  birthdate: string;
  location: { x: number; y: number };
};

async function testerProfile(userId: string): Promise<Tester | null> {
  const [row] = await getDb()
    .select({
      gender: profiles.gender,
      interestedIn: profiles.interestedIn,
      birthdate: profiles.birthdate,
      location: profiles.location,
      travelLocation: profiles.travelLocation,
      done: profiles.onboardingCompletedAt,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!row?.done || !row.location) return null;
  // While travelling (ADR 0029), demo people are made around the travel city, where the
  // tester is searching.
  const travelling = row.travelLocation && (await hasPremium(userId));
  const { travelLocation, ...rest } = row;
  return { ...rest, location: travelling && travelLocation ? travelLocation : row.location };
}

const handMade = and(eq(profiles.isDemo, true), like(profiles.userId, `${ID_PREFIX}%`));

/**
 * Hand-made demo profiles (the load-test crowd is counted separately): those `testerId`
 * made, or all of them.
 */
export async function countDemoProfiles(testerId?: string): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(profiles)
    .where(testerId ? and(handMade, eq(profiles.demoOwnerId, testerId)) : handMade);
  return row.n;
}

export class DemoSeedError extends Error {}

/**
 * Creates a batch of demo profiles around a tester. Most fit the tester's filters both
 * ways; about one in five deliberately doesn't (wrong age range, too far for them, or not
 * interested in the tester's gender), so mutual filtering can be seen working.
 */
export async function createDemoProfiles(testerId: string, count = DEMO_BATCH) {
  const tester = await testerProfile(testerId);
  if (!tester) throw new DemoSeedError("Finish onboarding (including location) first.");
  if ((await countDemoProfiles(testerId)) + count > MAX_DEMO_PROFILES) {
    throw new DemoSeedError(`You can have at most ${MAX_DEMO_PROFILES} demo profiles.`);
  }

  const db = getDb();
  const catalogue = await db.select({ id: interests.id }).from(interests);
  const testerInterests = (
    await db
      .select({ id: profileInterests.interestId })
      .from(profileInterests)
      .where(eq(profileInterests.userId, testerId))
  ).map((r) => r.id);
  const testerAge = ageOn(tester.birthdate);

  const created: string[] = [];
  // Names aren't repeated within a batch until a gender's list runs out.
  const unused: Record<Gender, string[]> = {
    woman: shuffled(NAMES.woman),
    man: shuffled(NAMES.man),
    nonbinary: shuffled(NAMES.nonbinary),
  };
  const nameFor = (g: Gender) => unused[g].pop() ?? pick(NAMES[g]);
  for (let i = 0; i < count; i++) {
    const misfit = chance(0.2) ? pick(["age", "distance", "gender"] as const) : null;
    const gender = pick(tester.interestedIn);
    const interestedIn: Gender[] =
      misfit === "gender"
        ? GENDER_VALUES.filter((g) => g !== tester.gender)
        : chance(0.3)
          ? [...GENDER_VALUES]
          : [tester.gender];
    const age = clampAge(testerAge + between(-8, 8));
    const [ageMin, ageMax] =
      misfit === "age" && testerAge > 25
        ? [18, Math.max(18, testerAge - 3)]
        : [
            clampAge(Math.min(age, testerAge) - between(2, 8)),
            clampAge(Math.max(age, testerAge) + between(2, 8)),
          ];
    const km =
      misfit === "distance"
        ? between(8, 20)
        : pick([between(1, 5), between(1, 5), between(5, 25), between(5, 25), between(25, 45)]);
    const maxDistanceKm: DistanceKm =
      misfit === "distance" ? 5 : pick(DISTANCE_STEPS_KM.filter((d) => d >= 50));
    const { lat, lng } = nearby(tester.location.y, tester.location.x, km);

    const id = `${ID_PREFIX}${randomUUID()}`;
    const firstName = nameFor(gender);
    await db.insert(users).values({ id, name: firstName, email: `${id}@demo.invalid` });
    await db.insert(profiles).values({
      userId: id,
      firstName,
      birthdate: birthdateForAge(age),
      gender,
      interestedIn,
      personality: between(0, 100),
      drinking: pick(DRINKING_VALUES.filter((v) => v !== "prefer_not_to_say")),
      smoking: pick(SMOKING_VALUES.filter((v) => v !== "prefer_not_to_say")),
      kids: pick(KIDS_VALUES.filter((v) => v !== "prefer_not_to_say")),
      bodyType: chance(0.6)
        ? pick(BODY_TYPE_VALUES.filter((v) => v !== "prefer_not_to_say"))
        : null,
      heightCm: between(152, 195),
      bio: chance(0.75) ? pick(BIOS) : "",
      genderDetails: chance(0.1) ? [pick(DETAILS_FOR[gender])] : [],
      location: sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`,
      locationUpdatedAt: sql`now()`,
      lifestyleCompletedAt: sql`now()`,
      onboardingCompletedAt: sql`now()`,
      ageMin: Math.min(ageMin, ageMax),
      ageMax: Math.max(ageMin, ageMax),
      maxDistanceKm,
      lastActiveAt: sql`now() - make_interval(hours => ${between(0, 240)})`,
      createdAt: sql`now() - make_interval(days => ${between(0, 60)})`,
      isDemo: true,
      demoOwnerId: testerId,
    });
    const shared = shuffled(testerInterests).slice(
      0,
      between(0, Math.min(3, testerInterests.length)),
    );
    const others = shuffled(catalogue.map((r) => r.id).filter((x) => !shared.includes(x)));
    const chosen = [...shared, ...others.slice(0, between(3, 8) - shared.length)];
    await db
      .insert(profileInterests)
      .values(chosen.map((interestId) => ({ userId: id, interestId })));
    await addPhoto(id, await gradientPhoto());
    // About a third have already liked the tester, so liking them back makes a match.
    if (chance(DEMO_LIKES_TESTER))
      await db.insert(likes).values({ likerId: id, likedId: testerId });
    created.push(id);
  }
  return created.length;
}

/** Demo profiles a tester may remove: their own, plus any without a tester. */
const removableBy = (testerId: string) =>
  and(handMade, or(eq(profiles.demoOwnerId, testerId), isNull(profiles.demoOwnerId)));

export async function countRemovableDemoProfiles(testerId: string): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(profiles)
    .where(removableBy(testerId));
  return row.n;
}

/**
 * Deletes demo profiles and their stored photos: those `testerId` made plus any without a
 * tester, or every one. Real profiles are never touched.
 */
export async function removeDemoProfiles(testerId?: string): Promise<number> {
  const db = getDb();
  const demo = await db
    .select({ id: profiles.userId })
    .from(profiles)
    .where(testerId ? removableBy(testerId) : handMade);
  const ids = demo.map((d) => d.id);
  if (ids.length === 0) return 0;
  const photoRows = await db
    .select({ id: photos.id })
    .from(photos)
    .where(inArray(photos.userId, ids));
  await photoStorage()
    .delete(photoRows.flatMap((p) => PHOTO_VARIANTS.map((v) => photoPath(p.id, v))))
    .catch((error: unknown) => console.error("Couldn't delete some demo photo files", error));
  await db.delete(users).where(inArray(users.id, ids));
  return ids.length;
}

/**
 * Moves a tester's chats with demo profiles back in time, so reminders and closing can be
 * tried without waiting days (ADR 0025). Only ever touches pairs of this tester and a
 * demo profile.
 */
export async function ageDemoChats(testerId: string, days: number): Promise<number> {
  const shift = sql`(${days} * interval '1 day')`;
  const demoPair = (t: { userA: AnyColumn; userB: AnyColumn }) =>
    sql`${testerId} in (${t.userA}, ${t.userB}) and exists (
      select 1 from ${profiles} d where d.is_demo
        and d.user_id = case when ${t.userA} = ${testerId} then ${t.userB} else ${t.userA} end)`;
  const db = getDb();
  const moved = await db
    .update(messages)
    .set({ createdAt: sql`${messages.createdAt} - ${shift}` })
    .where(demoPair(messages))
    .returning({ id: messages.id });
  await db
    .update(busyExtensions)
    .set({ createdAt: sql`${busyExtensions.createdAt} - ${shift}` })
    .where(demoPair(busyExtensions));
  return moved.length;
}

/**
 * Demo profiles the tester can currently swipe on (visible, not yet liked, passed or
 * matched), and how many of them already like the tester, i.e. how many matches are
 * waiting. Only demo profiles are counted, never real people.
 */
async function undecidedDemos(tester: Viewer) {
  const { people } = await listDiscover(tester, { sort: "common", pages: 10, undecided: true });
  const ids = people.filter((p) => p.isDemo).map((p) => p.userId);
  if (ids.length === 0) return { ids, likers: new Set<string>() };
  const rows = await getDb()
    .select({ id: likes.likerId })
    .from(likes)
    .where(and(eq(likes.likedId, tester.id), inArray(likes.likerId, ids)));
  return { ids, likers: new Set(rows.map((r) => r.id)) };
}

export async function demoMatchesWaiting(tester: Viewer) {
  const { ids, likers } = await undecidedDemos(tester);
  return { undecided: ids.length, likeYou: likers.size };
}

/**
 * Has about half of the undecided demo profiles that don't like the tester yet like them,
 * so matches can always be tried. Real people are never made to like anyone.
 */
export async function makeDemosLikeTester(tester: Viewer): Promise<number> {
  const { ids, likers } = await undecidedDemos(tester);
  const chosen = ids.filter((id) => !likers.has(id) && chance(0.5));
  if (chosen.length > 0) {
    await getDb()
      .insert(likes)
      .values(chosen.map((likerId) => ({ likerId, likedId: tester.id })))
      .onConflictDoNothing();
  }
  return chosen.length;
}

/**
 * The load-test crowd (src/demo/crowd.ts, Phase 7e), for trying the app at a realistic
 * size. Previews and local only: a preview has its own database branch, deleted when its
 * pull request closes, so the crowd never reaches production's data.
 */
export const crowdAllowed = () => process.env.VERCEL_ENV !== "production";

export { CROWD_BATCH, CROWD_POOL_SIZE, MAX_CROWD };

export const crowdSize = () => countCrowd(getDb());

/** Adds a batch of crowd people around the tester. Returns the crowd's new size. */
export async function growCrowd(testerId: string): Promise<number> {
  if (!crowdAllowed()) throw new DemoSeedError("The crowd is only for preview deployments.");
  const tester = await testerProfile(testerId);
  if (!tester) throw new DemoSeedError("Finish onboarding (including location) first.");
  if ((await crowdSize()) >= MAX_CROWD) {
    throw new DemoSeedError(`The crowd already has ${MAX_CROWD.toLocaleString("en")} people.`);
  }
  // The shared photo pool, written once per deployment's storage.
  const storage = photoStorage();
  const exists = async (path: string) => {
    const file = await storage.get(path);
    await file?.body.cancel();
    return Boolean(file);
  };
  const files = await crowdPoolFiles();
  if (!(await exists(files[files.length - 1].path))) {
    for (const file of files) {
      if (!(await exists(file.path))) await storage.put(file.path, file.body, "image/webp");
    }
  }
  return addCrowdBatch(getDb(), {
    centre: { lat: tester.location.y, lng: tester.location.x },
    likedUserId: testerId,
  });
}

export async function clearCrowd(): Promise<number> {
  if (!crowdAllowed()) throw new DemoSeedError("The crowd is only for preview deployments.");
  return removeCrowd(getDb());
}
