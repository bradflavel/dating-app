/**
 * Profiles and related data (ADR 0012, ADR 0015, ADR 0018).
 *
 * - One profile per user, deleted with the user.
 * - Religion and politics are special category data: the app only stores them while
 *   the user's latest consent record grants it (enforced in src/profile/data.ts).
 * - Location is stored coarse (rounded to ~1 km) to resist trilateration (ADR 0018).
 */
import { sql } from "drizzle-orm";
import {
  AGE_FILTER,
  DEFAULT_DISTANCE_KM,
  DISCOVER_VIEW_VALUES,
  DISTANCE_STEPS_KM,
} from "@/discovery/options";
import {
  boolean,
  date,
  geometry,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  timestamp,
  check,
} from "drizzle-orm/pg-core";
import {
  BODY_TYPE_VALUES,
  DRINKING_VALUES,
  GENDER_DETAIL_VALUES,
  GENDER_VALUES,
  KIDS_VALUES,
  MAX_BIO,
  POLITICS_VALUES,
  RELIGION_VALUES,
  SMOKING_VALUES,
} from "@/profile/options";
import { users } from "./auth";

export const genderEnum = pgEnum("gender", GENDER_VALUES);
export const genderDetailEnum = pgEnum("gender_detail", GENDER_DETAIL_VALUES);
export const drinkingEnum = pgEnum("drinking", DRINKING_VALUES);
export const smokingEnum = pgEnum("smoking", SMOKING_VALUES);
export const kidsEnum = pgEnum("kids", KIDS_VALUES);
export const bodyTypeEnum = pgEnum("body_type", BODY_TYPE_VALUES);
export const religionEnum = pgEnum("religion", RELIGION_VALUES);
export const politicsEnum = pgEnum("politics", POLITICS_VALUES);
export const consentKindEnum = pgEnum("consent_kind", ["sensitive_values"]);
export const discoverViewEnum = pgEnum("discover_view", DISCOVER_VIEW_VALUES);

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const profiles = pgTable(
  "profiles",
  {
    userId: text()
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    // Step 1: about you
    firstName: text().notNull(),
    birthdate: date({ mode: "string" }).notNull(),
    /** When a finished profile last corrected its birthday: allowed once, in the first week. */
    birthdateChangedAt: timestamp({ withTimezone: true }),
    gender: genderEnum().notNull(),
    /** Optional words about your gender, shown on your profile, never matched (ADR 0038). */
    genderDetails: genderDetailEnum()
      .array()
      .notNull()
      .default(sql`'{}'`),
    interestedIn: genderEnum().array().notNull(),
    /** A short bio, cleaned on save (src/text/clean.ts). Empty means none. */
    bio: text().notNull().default(""),
    // Step 3: lifestyle & values (all optional)
    personality: smallint(), // 0 = introvert … 100 = extrovert
    drinking: drinkingEnum(),
    smoking: smokingEnum(),
    kids: kidsEnum(),
    bodyType: bodyTypeEnum(),
    heightCm: smallint(),
    religion: religionEnum(),
    politics: politicsEnum(),
    showValuesOnProfile: boolean().notNull().default(false),
    // Step 4: location (coarse, ADR 0018)
    location: geometry({ type: "point", mode: "xy", srid: 4326 }),
    locationUpdatedAt: timestamp({ withTimezone: true }),
    /**
     * Travel mode (Premium, ADR 0029, ADR 0039): the place's name, looked up on the server,
     * and a point snapped to a ~5 km grid. Used instead of `location` while the person has
     * Premium; ignored once it lapses.
     */
    travelCity: text(),
    travelLocation: geometry({ type: "point", mode: "xy", srid: 4326 }),
    // Progress
    lifestyleCompletedAt: timestamp({ withTimezone: true }),
    onboardingCompletedAt: timestamp({ withTimezone: true }),
    // Preferences (ADR 0037): who you're open to, with interestedIn above. They decide who
    // you're shown to, so they don't change when you change your search.
    ageMin: smallint().notNull().default(AGE_FILTER.min),
    ageMax: smallint().notNull().default(AGE_FILTER.max),
    maxDistanceKm: smallint().notNull().default(DEFAULT_DISTANCE_KM),
    // Search (ADR 0037): what you're browsing now. Null means "the same as my preferences".
    // Search genders always stay within interestedIn.
    searchGenders: genderEnum().array(),
    searchAgeMin: smallint(),
    searchAgeMax: smallint(),
    searchDistanceKm: smallint(),
    /** Only show people whose age and distance preferences you fit. Gender always applies. */
    respectPreferences: boolean().notNull().default(true),
    /** Discover: hide people you've already liked or matched with (ADR 0022). */
    hideLikedInDiscover: boolean().notNull().default(false),
    /** Discover: also list people you've passed on, read-only (ADR 0022). */
    showPassedInDiscover: boolean().notNull().default(false),
    /** Discover: list, grid or swipe (Phase 4d). */
    discoverView: discoverViewEnum().notNull().default("list"),
    /** Updated (at most hourly) when someone uses the app; inactive people are hidden. */
    lastActiveAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Fake profiles for testing. Only listed testers ever see them (ADR 0020). */
    isDemo: boolean().notNull().default(false),
    /**
     * The tester who made this demo profile. Each tester has their own limit, and removes
     * only their own. Null for demo profiles made before this was recorded, or whose tester
     * has since deleted their account.
     */
    demoOwnerId: text().references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    index().using("gist", t.location),
    // Distance checks use geography (metres on the globe), so Discover's first pass
    // needs these to avoid checking every profile (Phase 7e load test).
    index("profiles_location_geography_idx").using("gist", sql`(${t.location}::geography)`),
    index("profiles_travel_location_geography_idx")
      .using("gist", sql`(${t.travelLocation}::geography)`)
      .where(sql`${t.travelLocation} is not null`),
    check(
      "profiles_travel_both_or_neither",
      sql`(${t.travelCity} is null) = (${t.travelLocation} is null)`,
    ),
    check("profiles_bio_length", sql`char_length(${t.bio}) <= ${sql.raw(String(MAX_BIO))}`),
    check(
      "profiles_age_filter_range",
      sql`${t.ageMin} >= 18 and ${t.ageMax} <= 100 and ${t.ageMin} <= ${t.ageMax}`,
    ),
    check(
      "profiles_distance_step",
      sql`${t.maxDistanceKm} in (${sql.raw(DISTANCE_STEPS_KM.join(", "))})`,
    ),
    check(
      "profiles_search_age_range",
      sql`(${t.searchAgeMin} is null) = (${t.searchAgeMax} is null) and (${t.searchAgeMin} is null or (${t.searchAgeMin} >= 18 and ${t.searchAgeMax} <= 100 and ${t.searchAgeMin} <= ${t.searchAgeMax}))`,
    ),
    check(
      "profiles_search_distance_step",
      sql`${t.searchDistanceKm} is null or ${t.searchDistanceKm} in (${sql.raw(DISTANCE_STEPS_KM.join(", "))})`,
    ),
    check(
      "profiles_search_genders_not_empty",
      sql`${t.searchGenders} is null or cardinality(${t.searchGenders}) > 0`,
    ),
    check("profiles_personality_range", sql`${t.personality} between 0 and 100`),
    check("profiles_height_range", sql`${t.heightCm} between 120 and 230`),
    check("profiles_interested_in_not_empty", sql`cardinality(${t.interestedIn}) > 0`),
  ],
);

/** Fixed catalogue of interests, seeded by migration, so filtering is reliable. */
export const interests = pgTable("interests", {
  id: serial().primaryKey(),
  slug: text().notNull().unique(),
  label: text().notNull(),
  category: text().notNull(),
});

export const profileInterests = pgTable(
  "profile_interests",
  {
    userId: text()
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    interestId: integer()
      .notNull()
      .references(() => interests.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.interestId] }), index().on(t.interestId)],
);

/**
 * Append-only consent log. The latest row per user and kind is the current state, and
 * history is kept as evidence of when consent was given or withdrawn.
 */
export const consents = pgTable(
  "consents",
  {
    id: serial().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: consentKindEnum().notNull(),
    granted: boolean().notNull(),
    policyVersion: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.userId, t.kind, t.createdAt)],
);
