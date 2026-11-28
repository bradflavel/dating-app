/**
 * What people are told about distance (ADR 0020). Only a coarse label ever leaves the
 * server. The labels alone don't stop someone measuring from many faked positions; what
 * does is the private offset on every stored location and the limit on location changes
 * (ADR 0031).
 */
export function distanceLabel(meters: number): string {
  const km = meters / 1000;
  if (km < 2) return "Under 2 km";
  if (km < 5) return "Under 5 km";
  if (km < 10) return "Under 10 km";
  if (km < 100) return `About ${Math.ceil(km / 5) * 5} km`;
  return `About ${Math.ceil(km / 25) * 25} km`;
}
