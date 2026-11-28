/**
 * Cities for travel mode (ADR 0029). A fixed list rather than free-text search: no
 * geocoding service sees what people type, and a city centre is as coarse as a home
 * location is rounded to (ADR 0018). Adding a city is a one-line change.
 */
export type TravelCity = { key: string; label: string; country: string; lat: number; lng: number };

export const TRAVEL_CITIES = [
  { key: "sydney", label: "Sydney", country: "Australia", lat: -33.8688, lng: 151.2093 },
  { key: "melbourne", label: "Melbourne", country: "Australia", lat: -37.8136, lng: 144.9631 },
  { key: "brisbane", label: "Brisbane", country: "Australia", lat: -27.4698, lng: 153.0251 },
  { key: "gold-coast", label: "Gold Coast", country: "Australia", lat: -28.0167, lng: 153.4 },
  { key: "perth", label: "Perth", country: "Australia", lat: -31.9523, lng: 115.8613 },
  { key: "adelaide", label: "Adelaide", country: "Australia", lat: -34.9285, lng: 138.6007 },
  { key: "canberra", label: "Canberra", country: "Australia", lat: -35.2809, lng: 149.13 },
  { key: "hobart", label: "Hobart", country: "Australia", lat: -42.8821, lng: 147.3272 },
  { key: "darwin", label: "Darwin", country: "Australia", lat: -12.4634, lng: 130.8456 },
  { key: "newcastle", label: "Newcastle", country: "Australia", lat: -32.9283, lng: 151.7817 },
  { key: "cairns", label: "Cairns", country: "Australia", lat: -16.9186, lng: 145.7781 },
  { key: "auckland", label: "Auckland", country: "New Zealand", lat: -36.8485, lng: 174.7633 },
  { key: "wellington", label: "Wellington", country: "New Zealand", lat: -41.2866, lng: 174.7756 },
  {
    key: "christchurch",
    label: "Christchurch",
    country: "New Zealand",
    lat: -43.5321,
    lng: 172.6362,
  },
  { key: "hamilton", label: "Hamilton", country: "New Zealand", lat: -37.787, lng: 175.2793 },
  { key: "tauranga", label: "Tauranga", country: "New Zealand", lat: -37.6878, lng: 176.1651 },
  { key: "dunedin", label: "Dunedin", country: "New Zealand", lat: -45.8788, lng: 170.5028 },
  { key: "queenstown", label: "Queenstown", country: "New Zealand", lat: -45.0312, lng: 168.6626 },
] as const satisfies readonly TravelCity[];

export type TravelCityKey = (typeof TRAVEL_CITIES)[number]["key"];

export function travelCity(key: string): TravelCity | undefined {
  return TRAVEL_CITIES.find((c) => c.key === key);
}
