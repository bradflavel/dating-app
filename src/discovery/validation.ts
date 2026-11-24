import { z } from "zod";
import { SHOW_ME_VALUES } from "@/profile/options";
import { AGE_FILTER, DEFAULT_SORT, DISTANCE_STEPS_KM, SORT_VALUES } from "./options";

/** Discover filters as submitted from the filters page. The server always re-checks. */
export const filtersSchema = z
  .object({
    showMe: z.enum(SHOW_ME_VALUES, "Choose who you'd like to see"),
    ageMin: z.number().int().min(AGE_FILTER.min).max(AGE_FILTER.max),
    ageMax: z.number().int().min(AGE_FILTER.min).max(AGE_FILTER.max),
    maxDistanceKm: z.union(
      DISTANCE_STEPS_KM.map((d) => z.literal(d)),
      "Choose a distance",
    ),
  })
  .refine((f) => f.ageMin <= f.ageMax, {
    path: ["ageMax"],
    message: "The oldest age can't be younger than the youngest",
  });
export type FiltersInput = z.infer<typeof filtersSchema>;

/** Discover's URL parameters. Anything unexpected falls back to the defaults. */
export const MAX_PAGES = 10;
export const discoverParamsSchema = z.object({
  sort: z.enum(SORT_VALUES).catch(DEFAULT_SORT),
  page: z.coerce.number().int().min(1).max(MAX_PAGES).catch(1),
});
