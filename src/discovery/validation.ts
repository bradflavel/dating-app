import { z } from "zod";
import { SHOW_ME_VALUES } from "@/profile/options";
import { FILTER_FIELDS } from "./filter-fields";
import { AGE_FILTER, DEFAULT_SORT, DISTANCE_STEPS_KM, SORT_VALUES } from "./options";

const basics = {
  showMe: z.enum(SHOW_ME_VALUES, "Choose who you'd like to see"),
  ageMin: z.number().int().min(AGE_FILTER.min).max(AGE_FILTER.max),
  ageMax: z.number().int().min(AGE_FILTER.min).max(AGE_FILTER.max),
  maxDistanceKm: z.union(
    DISTANCE_STEPS_KM.map((d) => z.literal(d)),
    "Choose a distance",
  ),
};
const agesInOrder = {
  path: ["ageMax"],
  message: "The oldest age can't be younger than the youngest",
};

/** A search, as submitted from the Filters page (ADR 0037). The server always re-checks. */
export const filtersSchema = z
  .object({
    ...basics,
    respectPreferences: z.boolean().default(true),
    hideLiked: z.boolean().default(false),
    showPassed: z.boolean().default(false),
  })
  .refine((f) => f.ageMin <= f.ageMax, agesInOrder);
export type FiltersInput = z.infer<typeof filtersSchema>;

/** Who someone is open to, from the Preferences page (ADR 0037). */
export const preferencesSchema = z.object(basics).refine((f) => f.ageMin <= f.ageMax, agesInOrder);

/**
 * The deeper filters' shape. Which values are allowed depends on the person's own answers
 * and interests, so that's checked in the data layer (src/discovery/filters.ts).
 */
export const filterSettingsSchema = z
  .array(
    z.object({
      field: z.enum(FILTER_FIELDS),
      values: z.array(z.string().min(1).max(40)).max(30),
      dealbreaker: z.boolean(),
    }),
  )
  .refine((s) => new Set(s.map((x) => x.field)).size === s.length, "Each filter once");

/** Discover's URL parameters. Anything unexpected falls back to the defaults. */
export const MAX_PAGES = 10;
export const discoverParamsSchema = z.object({
  sort: z.enum(SORT_VALUES).catch(DEFAULT_SORT),
  page: z.coerce.number().int().min(1).max(MAX_PAGES).catch(1),
  /** Swipe: show this person first (after undoing a pass on them). */
  first: z.string().min(1).max(100).optional().catch(undefined),
});
