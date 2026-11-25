/** Discover settings shared by the browser and the server (ADR 0012, ADR 0020). */

/**
 * Distance filter steps. Fixed coarse steps rather than any number, so the filter can't
 * be stepped 1 km at a time to narrow down where someone is (ADR 0020).
 */
export const DISTANCE_STEPS_KM = [2, 5, 10, 25, 50, 100, 200] as const;
export type DistanceKm = (typeof DISTANCE_STEPS_KM)[number];
export const DEFAULT_DISTANCE_KM: DistanceKm = 50;

/** Age filter bounds (the app is 18+). */
export const AGE_FILTER = { min: 18, max: 100 } as const;

/** People who haven't opened the app for this long are hidden, as ADR 0012 says openly. */
export const INACTIVE_AFTER_DAYS = 30;

/** How many people each page of Discover shows. */
export const PAGE_SIZE = 20;

export const SORTS = [
  { value: "common", label: "Most in common" },
  { value: "nearest", label: "Nearest" },
  { value: "newest", label: "Newest" },
  { value: "active", label: "Recently active" },
] as const;
export type Sort = (typeof SORTS)[number]["value"];
export const SORT_VALUES = SORTS.map((s) => s.value) as [Sort, ...Sort[]];
export const DEFAULT_SORT: Sort = "common";

/** How Discover shows results (Phase 4d). Remembered per person, so every device agrees. */
export const DISCOVER_VIEWS = [
  { value: "list", label: "List" },
  { value: "grid", label: "Grid" },
  { value: "swipe", label: "Swipe" },
] as const;
export type DiscoverView = (typeof DISCOVER_VIEWS)[number]["value"];
export const DISCOVER_VIEW_VALUES = DISCOVER_VIEWS.map((v) => v.value) as [
  DiscoverView,
  ...DiscoverView[],
];
