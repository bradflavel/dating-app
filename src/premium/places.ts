import "server-only";
import { z } from "zod";
import { withoutInvisible } from "@/text/clean";

export { snapToGrid, TRAVEL_GRID } from "./travel-grid";

/**
 * Places for travel mode (ADR 0039), looked up with MapTiler's geocoding from the server,
 * so a person's searches and address never go to MapTiler from their browser.
 *
 * - Travel points snap to a grid of about 5 km, so a pin can't be nudged around someone
 *   to narrow down where they live (ADR 0031).
 * - The "Visiting …" name always comes from looking up the snapped point here. The browser
 *   only ever sends coordinates, so nobody can put their own words on their card.
 */

export type Place = { label: string; detail: string; lat: number; lng: number };

export class PlaceSearchError extends Error {}

const feature = z.object({
  text: z.string(),
  place_name: z.string(),
  place_type: z.array(z.string()).default([]),
  center: z.tuple([z.number(), z.number()]),
});
const response = z.object({ features: z.array(feature) });
type Feature = z.infer<typeof feature>;

/** Kinds of result that are a place someone travels to, not a street or a shop. */
const PLACE_KINDS = [
  "locality",
  "municipality",
  "place",
  "municipal_district",
  "joint_municipality",
  "neighbourhood",
  "county",
  "subregion",
  "region",
  "country",
];

const clean = (text: string, max: number) => withoutInvisible(text).trim().slice(0, max);

const isPlace = (f: Feature) => f.place_type.some((t) => PLACE_KINDS.includes(t));

type Lookup = (path: string, params: Record<string, string>) => Promise<unknown>;

/**
 * The key for search. MapTiler's free plan allows one key, so it's normally the map's own
 * key; a separate secret key can be set on a paid plan.
 */
const searchKey = () =>
  process.env.MAPTILER_SERVER_KEY?.trim() || process.env.NEXT_PUBLIC_MAPTILER_KEY?.trim();

/** Calls MapTiler. Errors never include the address, which holds the key. */
const maptiler: Lookup = async (path, params) => {
  const key = searchKey();
  if (!key) throw new PlaceSearchError("Place search isn't set up yet.");
  const url = new URL(`https://api.maptiler.com/geocoding/${path}.json`);
  for (const [k, v] of Object.entries({ ...params, key })) url.searchParams.set(k, v);
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
  } catch {
    throw new PlaceSearchError("Place search isn't answering. Try again in a moment.");
  }
  if (!res.ok) {
    console.error("Place search failed", { status: res.status });
    throw new PlaceSearchError("Place search isn't answering. Try again in a moment.");
  }
  return res.json();
};

let lookup: Lookup = maptiler;

/** Test helper: answer lookups without calling MapTiler. */
export function setPlaceLookupForTests(fake: Lookup | undefined): void {
  lookup = fake ?? maptiler;
}

/** Up to five places matching what someone typed. */
export async function searchPlaces(query: string): Promise<Place[]> {
  const q = clean(query, 80);
  if (q.length < 2) return [];
  const parsed = response.safeParse(
    await lookup(encodeURIComponent(q), { limit: "8", language: "en", autocomplete: "true" }),
  );
  if (!parsed.success) throw new PlaceSearchError("Place search gave an answer I can't read.");
  return parsed.data.features
    .filter(isPlace)
    .slice(0, 5)
    .map((f) => ({
      label: clean(f.text, 60),
      detail: clean(f.place_name, 120),
      lat: f.center[1],
      lng: f.center[0],
    }));
}

/**
 * Which name to show for a dropped pin, best first. MapTiler's "place" is the town or city
 * people know ("Brisbane"), where "municipality" can be a suburb ("Red Hill"). Somewhere a
 * town isn't listed at all, the nearest village is the best there is ("Lemon" for a pin in
 * Hinunangan), which is why a place chosen from search keeps its own name (confirmedName).
 */
const NAMING_ORDER = [
  "place",
  "locality",
  "municipality",
  "joint_municipality",
  "municipal_district",
  "neighbourhood",
  "county",
  "subregion",
  "region",
  "country",
];

/** The name to show for a point, or null if there isn't one (out at sea, say). */
export async function placeName(lat: number, lng: number): Promise<string | null> {
  let raw: unknown;
  try {
    raw = await lookup(`${lng},${lat}`, { language: "en" });
  } catch {
    return null;
  }
  const parsed = response.safeParse(raw);
  if (!parsed.success) return null;
  const rank = (f: Feature) =>
    Math.min(...f.place_type.map((t) => NAMING_ORDER.indexOf(t)).filter((i) => i >= 0));
  const best = parsed.data.features.filter(isPlace).sort((a, b) => rank(a) - rank(b))[0];
  return best ? clean(best.text, 60) || null : null;
}

/** Kilometres between two points, near enough for checking a place is nearby. */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

/** How far a searched place can be from the snapped pin and still lend it its name. */
const CONFIRM_WITHIN_KM = 8;

/**
 * The name of a place someone chose from search, if it checks out: searching for it again
 * here finds a place of exactly that name near the pin. The browser's word is never taken
 * on its own, so nobody can put made-up text on their card.
 */
export async function confirmedName(
  name: string,
  near: { lat: number; lng: number },
): Promise<string | null> {
  const wanted = clean(name, 60);
  if (wanted.length < 2) return null;
  try {
    const found = await searchPlaces(wanted);
    const match = found.find((p) => p.label === wanted && kmBetween(p, near) <= CONFIRM_WITHIN_KM);
    return match?.label ?? null;
  } catch {
    return null;
  }
}
