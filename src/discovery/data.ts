import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import {
  discoveryFilters,
  interests,
  likes,
  matches,
  passes,
  photos,
  profileInterests,
  profiles,
} from "@/db/schema";
import { genderDetailLabels, personalityType, sortGenders, type Gender } from "@/profile/options";
import { distanceLabel } from "./distance";
import { answerLabel, SENSITIVE_FILTER_FIELDS, type FilterField } from "./filter-fields";
import { matchesFilter, meetsDealbreakers, preferencesMatched } from "./filter-sql";
import {
  INACTIVE_AFTER_DAYS,
  PAGE_SIZE,
  type DiscoverView,
  type DistanceKm,
  type Sort,
} from "./options";
import { travelCity } from "@/premium/cities";
import { premiumActive } from "@/premium/sql";
import { blockedBetween, suspended } from "@/safety/sql";
import { isDemoTester } from "./testers";

/**
 * Discover (ADR 0012, ADR 0020, ADR 0037). One rule decides who a viewer finds,
 * `inSearch`, and everything else (the list, profile pages, photo access) goes through it.
 *
 * Everyone has stable preferences (who they're open to) and a search (what they're
 * browsing now, which starts as their preferences). The viewer finds people within their
 * search. Gender always works both ways. With "respect their preferences" ticked, the
 * default, the other person's age and distance preferences must fit the viewer too.
 * Changing a search never changes who finds you. There is no hidden score; the order is
 * whichever sort the viewer picked.
 */

/** Who is looking. Testers (DEMO_TESTER_EMAILS) also see demo profiles. */
export type Viewer = { id: string; email: string };

const v = alias(profiles, "v");
const c = alias(profiles, "c");
/** Filter rows are always aliased `f`, which the SQL in filter-sql.ts refers to. */
const f = alias(discoveryFilters, "f");

const ageOf = (birthdate: SQLWrapper) =>
  sql<number>`extract(year from age(current_date, ${birthdate}))::int`;

/** The viewer's search, which is their preferences wherever they haven't changed it. */
const search = {
  genders: sql`coalesce(${v.searchGenders}, ${v.interestedIn})`,
  ageMin: sql`coalesce(${v.searchAgeMin}, ${v.ageMin})`,
  ageMax: sql`coalesce(${v.searchAgeMax}, ${v.ageMax})`,
  km: sql<number>`coalesce(${v.searchDistanceKm}, ${v.maxDistanceKm})`,
};

/**
 * Whether someone is in travel mode right now (ADR 0029): a travel city is set and they
 * still have Premium. If Premium lapses, they're back home straight away, with no job
 * needed to switch it off.
 */
const travelling = (p: typeof v | typeof c) =>
  sql<boolean>`(${p.travelLocation} is not null and ${premiumActive(p.userId)})`;

/** Where someone is for Discover: their travel city while travelling, otherwise home. */
const placeOf = (p: typeof v | typeof c) =>
  sql`(case when ${travelling(p)} then ${p.travelLocation} else ${p.location} end)`;

const meters = sql<number>`ST_Distance(${placeOf(c)}::geography, ${placeOf(v)}::geography)`;

/**
 * Distance bucket used for sorting, matching what's shown (src/discovery/distance.ts).
 * Sorting by exact distance would leak finer detail than the label does.
 */
const distanceBucket = sql<number>`case
  when ${meters} < 2000 then 0
  when ${meters} < 5000 then 1
  when ${meters} < 10000 then 2
  when ${meters} < 100000 then 2 + ceil(${meters} / 5000)
  else 100 + ceil(${meters} / 25000) end`;

const sharedInterests = sql<number>`(
  select count(*)::int from profile_interests a
  join profile_interests b on a.interest_id = b.interest_id
  where a.user_id = ${v.userId} and b.user_id = ${c.userId})`;

/**
 * Blocked (either way) or suspended people are hidden from each other everywhere: in
 * Discover, on profile pages, in photos and in chat, matched or not (ADR 0024).
 */
function neverHidden(): SQL {
  return sql`not ${blockedBetween(v.userId, c.userId)} and not ${suspended(c.userId)}`;
}

/** Hidden after a month away (ADR 0012): they aren't really available. */
const recentlyActive = sql`${c.lastActiveAt} > now() - make_interval(days => ${INACTIVE_AFTER_DAYS})`;
const hasPhoto = sql`exists (select 1 from ${photos} where ${photos.userId} = ${c.userId})`;

/**
 * Whether the viewer fits the candidate's preferences: gender, age and distance. Gender
 * is always required (ADR 0037); age and distance only while the viewer respects them.
 */
const fitsTheirAge = sql`${ageOf(v.birthdate)} between ${c.ageMin} and ${c.ageMax}`;
const withinTheirDistance = sql`ST_DWithin(${placeOf(c)}::geography, ${placeOf(v)}::geography, ${c.maxDistanceKm} * 1000)`;
const fitsTheirPreferences = sql<boolean>`(${v.gender} = any(${c.interestedIn}) and ${fitsTheirAge} and ${withinTheirDistance})`;

/** The visibility rule: who the viewer finds. `v` is the viewer's profile, `c` the candidate's. */
function inSearch(viewer: Viewer): SQL {
  return and(
    eq(v.userId, viewer.id),
    isNotNull(v.onboardingCompletedAt),
    ne(c.userId, v.userId),
    neverHidden(),
    isNotNull(c.onboardingCompletedAt),
    recentlyActive,
    hasPhoto,
    // Gender works both ways, always: nobody is shown to people of a gender they aren't
    // open to, whatever anyone's search says (ADR 0037).
    sql`${c.gender} = any(${v.interestedIn})`,
    sql`${c.gender} = any(${search.genders})`,
    sql`${v.gender} = any(${c.interestedIn})`,
    sql`${ageOf(c.birthdate)} between ${search.ageMin} and ${search.ageMax}`,
    sql`(not ${v.respectPreferences} or ${fitsTheirAge})`,
    // A first pass the geography indexes can answer (Phase 7e load test): wherever the
    // candidate is, home or travel city, they must be within the viewer's search distance.
    // It's implied by the exact rule on the next line, so it never changes who's visible;
    // it just means only nearby people are checked one by one.
    sql`(ST_DWithin(${c.location}::geography, ${placeOf(v)}::geography, ${search.km} * 1000)
      or ST_DWithin(${c.travelLocation}::geography, ${placeOf(v)}::geography, ${search.km} * 1000))`,
    sql`ST_DWithin(${placeOf(c)}::geography, ${placeOf(v)}::geography,
      (case when ${v.respectPreferences} then least(${search.km}, ${c.maxDistanceKm}) else ${search.km} end) * 1000)`,
    // Deeper filters (ADR 0021): each person's dealbreakers must be met by the other.
    meetsDealbreakers(v, c),
    meetsDealbreakers(c, v),
    isDemoTester(viewer.email) ? undefined : eq(c.isDemo, false),
  )!;
}

/** Shared interests plus the viewer's (non-dealbreaker) preferences the other person matches. */
const inCommon = sql<number>`${sharedInterests} + ${preferencesMatched(v, c)}`;

/** The viewer and candidate are matched (ADR 0022). */
const matchedPair = sql`exists (
  select 1 from ${matches} m
  where (m.user_a = ${v.userId} and m.user_b = ${c.userId})
     or (m.user_a = ${c.userId} and m.user_b = ${v.userId}))`;

/**
 * Who a viewer can look at (profile pages, photos, chat): anyone they can see in Discover,
 * plus their matches. A match outlives later filter changes, so people never lose sight
 * of someone they've matched with, but not a block or suspension (ADR 0024). With
 * Premium, also anyone who liked them, whatever either person's filters (ADR 0036).
 */
function canSee(viewer: Viewer): SQL {
  return or(
    inSearch(viewer),
    and(eq(v.userId, viewer.id), ne(c.userId, v.userId), neverHidden(), matchedPair),
    premiumLiker(viewer),
  )!;
}

/** Who the viewer can like, pass on or undo a pass on: Discover's rule, plus likers with Premium. */
function canDecide(viewer: Viewer): SQL {
  return or(inSearch(viewer), premiumLiker(viewer))!;
}

const viewerLiked = sql`exists (select 1 from ${likes} l where l.liker_id = ${v.userId} and l.liked_id = ${c.userId})`;
const viewerPassed = sql`exists (select 1 from ${passes} p where p.passer_id = ${v.userId} and p.passed_id = ${c.userId})`;

/** Where the viewer stands with each person in the list (ADR 0022). */
export type Relation = "none" | "liked" | "matched" | "passed";
const relation = sql<Relation>`case
  when ${matchedPair} then 'matched'
  when ${viewerLiked} then 'liked'
  when ${viewerPassed} then 'passed'
  else 'none' end`;

/**
 * Discover is a search, so people you've liked or matched stay in it, marked, unless you
 * choose to hide them. People you've passed on are hidden unless you choose to show them
 * (read-only: undoing a pass is a Premium feature, ADR 0013).
 */
const resultOptions = and(
  sql`(not ${v.hideLikedInDiscover} or not (${viewerLiked} or ${matchedPair}))`,
  sql`(${v.showPassedInDiscover} or not ${viewerPassed})`,
)!;

const orderFor: Record<Sort, SQL[]> = {
  common: [desc(inCommon), asc(distanceBucket)],
  nearest: [asc(distanceBucket), desc(inCommon)],
  newest: [desc(c.createdAt)],
  active: [desc(c.lastActiveAt)],
};

const mainPhoto = sql<string | null>`(
  select ${photos.id} from ${photos} where ${photos.userId} = ${c.userId}
  order by ${photos.position} limit 1)`;

export type DiscoverPerson = {
  userId: string;
  firstName: string;
  age: number;
  distance: string;
  photoId: string | null;
  sharedInterests: string[];
  isDemo: boolean;
  relation: Relation;
  /** The city they're visiting in travel mode, so nobody mistakes them for a local. */
  visiting: string | null;
  /** Whether you fit their preferences (gender, age, distance) as well as they fit your search. */
  fitsTheirPreferences: boolean;
  /** They've liked you (only ever listed in "Likes you", which needs Premium). */
  likedYou: boolean;
};

/** The travel city's key while someone is travelling, otherwise null. */
const visitingKey = (p: typeof v | typeof c) =>
  sql<string | null>`case when ${travelling(p)} then ${p.travelCity} end`;

const cityLabel = (key: string | null) => (key ? (travelCity(key)?.label ?? null) : null);

/** When this person liked the viewer, if they have. */
const likedViewerAt = sql<Date | null>`(
  select l.created_at from ${likes} l where l.liker_id = ${c.userId} and l.liked_id = ${v.userId})`;

/**
 * Someone who liked the viewer (ADR 0036). Filters don't apply either way: a like says
 * they're interested. Blocks, suspensions, unfinished profiles, people without a photo or
 * away for a month, and the demo rule still do.
 */
function likedViewer(viewer: Viewer): SQL {
  return and(
    eq(v.userId, viewer.id),
    isNotNull(v.onboardingCompletedAt),
    ne(c.userId, v.userId),
    neverHidden(),
    isNotNull(c.onboardingCompletedAt),
    recentlyActive,
    hasPhoto,
    sql`${likedViewerAt} is not null`,
    isDemoTester(viewer.email) ? undefined : eq(c.isDemo, false),
  )!;
}

/**
 * Premium's view of the people who liked them: they can open their profile, see their
 * photos and like them back or pass. Checked in SQL, so no page can widen it.
 */
function premiumLiker(viewer: Viewer): SQL {
  return and(likedViewer(viewer), premiumActive(v.userId))!;
}

/** "Likes you" (ADR 0028, ADR 0036): people who liked the viewer and are waiting for an answer. */
function likesYou(viewer: Viewer): SQL {
  return and(likedViewer(viewer), sql`${relation} = 'none'`)!;
}

/**
 * How many people fit the viewer's current search and finished joining after `since`,
 * and the viewer hasn't decided on yet. For search alerts (ADR 0030).
 */
export async function countNewSince(viewer: Viewer, since: Date): Promise<number> {
  const [{ total }] = await getDb()
    .select({ total: sql<number>`count(*)::int` })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(
      and(
        inSearch(viewer),
        sql`${relation} = 'none'`,
        sql`${c.onboardingCompletedAt} > ${since.toISOString()}`,
      ),
    );
  return total;
}

/**
 * How many people are waiting in "Likes you". Filters never apply (ADR 0031, ADR 0036),
 * so narrowing them can't reveal who liked you without Premium, and the count always
 * equals Premium's list.
 */
export async function countLikesYou(viewer: Viewer): Promise<number> {
  const [{ total }] = await getDb()
    .select({ total: sql<number>`count(*)::int` })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(likesYou(viewer));
  return total;
}

/**
 * The Discover results. `undecided` is the swipe view: only people the viewer hasn't
 * liked, passed or matched with, so each card asks for a decision. `likesYou` lists the
 * people waiting in "Likes you" instead, most recent like first. `first` puts one person
 * at the front, for swipe's undo. Only likesYou() in
 * src/likes/data.ts asks for that list, after checking Premium.
 */
export async function listDiscover(
  viewer: Viewer,
  {
    sort,
    pages,
    undecided = false,
    likesYou: likers = false,
    first,
  }: { sort: Sort; pages: number; undecided?: boolean; likesYou?: boolean; first?: string },
): Promise<{ total: number; people: DiscoverPerson[] }> {
  const db = getDb();
  const where = likers
    ? likesYou(viewer)
    : and(inSearch(viewer), resultOptions, undecided ? sql`${relation} = 'none'` : undefined)!;
  // `first` only moves someone who's already in the results to the front.
  const order = [
    ...(first ? [desc(sql`${c.userId} = ${first}`)] : []),
    ...(likers ? [desc(likedViewerAt)] : orderFor[sort]),
  ];
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(where);

  const rows = await db
    .select({
      userId: c.userId,
      firstName: c.firstName,
      age: ageOf(c.birthdate),
      meters,
      photoId: mainPhoto,
      isDemo: c.isDemo,
      relation,
      visiting: visitingKey(c),
      fitsTheirPreferences: likers
        ? sql<boolean>`(${inSearch(viewer)}) and ${fitsTheirPreferences}`
        : fitsTheirPreferences,
      likedYou: likers ? sql<boolean>`true` : sql<boolean>`false`,
    })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(where)
    .orderBy(...order, asc(c.userId))
    .limit(PAGE_SIZE * pages);

  const shared = await sharedInterestLabels(
    viewer.id,
    rows.map((r) => r.userId),
  );
  return {
    total,
    people: rows.map((r) => ({
      userId: r.userId,
      firstName: r.firstName,
      age: r.age,
      distance: distanceLabel(r.meters),
      photoId: r.photoId,
      sharedInterests: shared.get(r.userId) ?? [],
      isDemo: r.isDemo,
      relation: r.relation,
      visiting: cityLabel(r.visiting),
      fitsTheirPreferences: r.fitsTheirPreferences,
      likedYou: r.likedYou,
    })),
  };
}

/** Labels of interests the viewer shares with each of `userIds`, alphabetically. */
async function sharedInterestLabels(viewerId: string, userIds: string[]) {
  const result = new Map<string, string[]>();
  if (userIds.length === 0) return result;
  const theirs = alias(profileInterests, "theirs");
  const rows = await getDb()
    .select({ userId: theirs.userId, label: interests.label })
    .from(profileInterests)
    .innerJoin(theirs, eq(theirs.interestId, profileInterests.interestId))
    .innerJoin(interests, eq(interests.id, profileInterests.interestId))
    .where(and(eq(profileInterests.userId, viewerId), inArray(theirs.userId, userIds)))
    .orderBy(asc(interests.label));
  for (const row of rows) {
    result.set(row.userId, [...(result.get(row.userId) ?? []), row.label]);
  }
  return result;
}

/** Whether `ownerId` is someone the viewer can currently see in Discover. */
export async function isVisibleTo(viewer: Viewer, ownerId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: c.userId })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(and(inSearch(viewer), eq(c.userId, ownerId)));
  return Boolean(row);
}

/**
 * Whether the viewer may like, pass on or undo a pass on `ownerId`: someone they can see
 * in Discover, or (with Premium) someone who liked them (ADR 0036). Nobody can like a
 * person they couldn't have been shown.
 */
export async function canDecideOn(viewer: Viewer, ownerId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: c.userId })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(and(canDecide(viewer), eq(c.userId, ownerId)));
  return Boolean(row);
}

/** Whether the viewer may look at `ownerId`'s profile and photos: visible, matched, or a liker with Premium. */
export async function canSeeProfile(viewer: Viewer, ownerId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: c.userId })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(and(canSee(viewer), eq(c.userId, ownerId)));
  return Boolean(row);
}

/**
 * Everything a profile page shows, or null if the viewer can't see this person. Viewers
 * can always load their own, for "Preview my profile".
 */
export async function getVisibleProfile(viewer: Viewer, userId: string) {
  const db = getDb();
  const [row] = await db
    .select({
      profile: c,
      age: ageOf(c.birthdate),
      meters,
      viewerSearchKm: search.km,
      fitsThem: fitsTheirPreferences,
      matched: sql<boolean>`${matchedPair}`,
      liked: sql<boolean>`${viewerLiked}`,
      passed: sql<boolean>`${viewerPassed}`,
      discoverable: sql<boolean>`${inSearch(viewer)}`,
      decidable: sql<boolean>`${canDecide(viewer)}`,
      likedYou: sql<boolean>`${likedViewerAt} is not null`,
      visiting: visitingKey(c),
    })
    .from(v)
    .innerJoin(c, sql`true`)
    .where(
      // Your own profile is always yours to preview; anyone else's goes through the rule.
      userId === viewer.id
        ? and(eq(v.userId, viewer.id), eq(c.userId, viewer.id))
        : and(canSee(viewer), eq(c.userId, userId)),
    );
  if (!row) return null;

  const [theirInterests, shared, photoRows, matched] = await Promise.all([
    db
      .select({ label: interests.label })
      .from(profileInterests)
      .innerJoin(interests, eq(interests.id, profileInterests.interestId))
      .where(eq(profileInterests.userId, userId))
      .orderBy(asc(interests.label)),
    sharedInterestLabels(viewer.id, [userId]),
    db
      .select({ id: photos.id })
      .from(photos)
      .where(eq(photos.userId, userId))
      .orderBy(asc(photos.position)),
    db
      .select({ field: f.field })
      .from(f)
      .innerJoin(profiles, eq(profiles.userId, userId))
      .where(and(eq(f.userId, viewer.id), matchesFilter(profiles))),
  ]);
  const p = row.profile;
  const answers: Record<Exclude<FilterField, "interests">, string | null> = {
    personality: p.personality === null ? null : personalityType(p.personality),
    drinking: p.drinking,
    smoking: p.smoking,
    kids: p.kids,
    body_type: p.bodyType,
    religion: p.religion,
    politics: p.politics,
  };
  // Which of the viewer's filters this person matches, worded about them. Religion and
  // politics are only named if their owner chose to show them (ADR 0021).
  const matchesYourFilters = matched
    .map((m) => m.field)
    .filter((f): f is Exclude<FilterField, "interests"> => f !== "interests")
    .filter((f) => !SENSITIVE_FILTER_FIELDS.includes(f) || p.showValuesOnProfile)
    .map((f) => answerLabel(f, answers[f] ?? ""))
    .filter((label): label is string => Boolean(label));
  return {
    userId: p.userId,
    firstName: p.firstName,
    age: row.age,
    bio: p.bio,
    /** Only what they chose to add; never used for matching (ADR 0038). */
    genderDetails: genderDetailLabels(p.genderDetails),
    distance: distanceLabel(row.meters),
    visiting: cityLabel(row.visiting),
    viewerSearchKm: row.viewerSearchKm as DistanceKm,
    /** Whether the viewer fits this person's preferences (gender, age and distance). */
    fitsTheirPreferences: row.fitsThem,
    isDemo: p.isDemo,
    photoIds: photoRows.map((r) => r.id),
    interests: theirInterests.map((i) => i.label),
    sharedInterests: shared.get(userId) ?? [],
    matchesYourFilters,
    matched: row.matched,
    liked: row.liked,
    passed: row.passed,
    /** In the viewer's search now (a match or a liker may not be). */
    discoverable: row.discoverable,
    /** Can be liked, passed on or un-passed: in Discover, or a liker with Premium. */
    decidable: row.decidable,
    likedYou: row.likedYou,
    lifestyle: {
      personality: p.personality,
      drinking: p.drinking,
      smoking: p.smoking,
      kids: p.kids,
      bodyType: p.bodyType,
      heightCm: p.heightCm,
      // Values are only ever shown when their owner chose to show them (ADR 0015).
      religion: p.showValuesOnProfile ? p.religion : null,
      politics: p.showValuesOnProfile ? p.politics : null,
    },
  };
}

/** Search genders must stay within your preferences (ADR 0037). */
export class OutsidePreferencesError extends Error {
  constructor() {
    super("Add them to your preferences first: you can only search for people you're open to.");
  }
}

const within = (genders: readonly Gender[], allowed: readonly Gender[]) =>
  genders.every((g) => allowed.includes(g));

/**
 * The viewer's search, as Discover uses it: their preferences wherever they haven't
 * changed it, and their preferences alongside (ADR 0037).
 */
export async function getFilters(userId: string) {
  const [row] = await getDb()
    .select({
      preferences: {
        interestedIn: profiles.interestedIn,
        ageMin: profiles.ageMin,
        ageMax: profiles.ageMax,
        maxDistanceKm: profiles.maxDistanceKm,
      },
      searchGenders: profiles.searchGenders,
      searchAgeMin: profiles.searchAgeMin,
      searchAgeMax: profiles.searchAgeMax,
      searchDistanceKm: profiles.searchDistanceKm,
      respectPreferences: profiles.respectPreferences,
      hideLiked: profiles.hideLikedInDiscover,
      showPassed: profiles.showPassedInDiscover,
      view: profiles.discoverView,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!row) return null;
  const p = row.preferences;
  const genders =
    row.searchGenders && within(row.searchGenders, p.interestedIn)
      ? row.searchGenders
      : p.interestedIn;
  return {
    interestedIn: genders,
    ageMin: row.searchAgeMin ?? p.ageMin,
    ageMax: row.searchAgeMax ?? p.ageMax,
    maxDistanceKm: (row.searchDistanceKm ?? p.maxDistanceKm) as DistanceKm,
    respectPreferences: row.respectPreferences,
    hideLiked: row.hideLiked,
    showPassed: row.showPassed,
    view: row.view,
    preferences: { ...p, maxDistanceKm: p.maxDistanceKm as DistanceKm },
  };
}

/**
 * Saves the viewer's search. It never changes their preferences, so it never changes who
 * finds them. Genders outside their preferences are refused, or with `clamp` (used by
 * saved searches made before a preferences change) replaced by the preferences.
 */
export async function saveFilters(
  userId: string,
  input: {
    genders: readonly Gender[];
    ageMin: number;
    ageMax: number;
    maxDistanceKm: DistanceKm;
    respectPreferences?: boolean;
    hideLiked?: boolean;
    showPassed?: boolean;
  },
  { clamp = false }: { clamp?: boolean } = {},
): Promise<void> {
  const [own] = await getDb()
    .select({ interestedIn: profiles.interestedIn })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!own) return;
  const wanted = sortGenders(input.genders);
  const fits = wanted.length > 0 && within(wanted, own.interestedIn);
  if (!fits && !clamp) throw new OutsidePreferencesError();
  await getDb()
    .update(profiles)
    .set({
      searchGenders: fits ? wanted : null,
      searchAgeMin: input.ageMin,
      searchAgeMax: input.ageMax,
      searchDistanceKm: input.maxDistanceKm,
      ...(input.respectPreferences === undefined
        ? {}
        : { respectPreferences: input.respectPreferences }),
      ...(input.hideLiked === undefined ? {} : { hideLikedInDiscover: input.hideLiked }),
      ...(input.showPassed === undefined ? {} : { showPassedInDiscover: input.showPassed }),
      updatedAt: sql`now()`,
    })
    .where(eq(profiles.userId, userId));
}

/**
 * Saves who the viewer is open to (ADR 0037). These decide who they're shown to. A search
 * gender they're no longer open to is dropped, so a search can never reach outside them.
 */
export async function savePreferences(
  userId: string,
  input: { genders: readonly Gender[]; ageMin: number; ageMax: number; maxDistanceKm: DistanceKm },
): Promise<void> {
  const genders = sortGenders(input.genders);
  if (genders.length === 0) throw new Error("Preferences need at least one gender");
  await getDb()
    .update(profiles)
    .set({
      interestedIn: genders,
      ageMin: input.ageMin,
      ageMax: input.ageMax,
      maxDistanceKm: input.maxDistanceKm,
      searchGenders: sql`case when ${profiles.searchGenders} <@ ${sql.param(genders)}::gender[]
        then ${profiles.searchGenders} end`,
      updatedAt: sql`now()`,
    })
    .where(eq(profiles.userId, userId));
}

/** Marks someone as active, at most once an hour so it's not a write on every page. */
export async function touchActivity(userId: string): Promise<void> {
  await getDb()
    .update(profiles)
    .set({ lastActiveAt: sql`now()` })
    .where(
      and(eq(profiles.userId, userId), sql`${profiles.lastActiveAt} < now() - interval '1 hour'`),
    );
}

/** Remembers how someone likes to see Discover. */
export async function setDiscoverView(userId: string, view: DiscoverView): Promise<void> {
  await getDb().update(profiles).set({ discoverView: view }).where(eq(profiles.userId, userId));
}
