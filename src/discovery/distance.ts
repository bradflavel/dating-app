/**
 * What people are told about distance (ADR 0020). Locations are already rounded to ~1 km
 * when stored (ADR 0018); on top of that, only a coarse bucket ever leaves the server, so
 * repeated searches from faked positions can't be combined to pinpoint someone.
 */
export function distanceLabel(meters: number): string {
  const km = meters / 1000;
  if (km < 2) return "Under 2 km";
  if (km < 5) return "Under 5 km";
  if (km < 10) return "Under 10 km";
  if (km < 100) return `About ${Math.ceil(km / 5) * 5} km`;
  return `About ${Math.ceil(km / 25) * 25} km`;
}
