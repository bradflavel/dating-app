/**
 * The travel grid (ADR 0039), shared by the map (to show where a pin will land) and the
 * server (which snaps again, since nothing from the browser is trusted).
 */

/** Grid size in degrees: about 5.5 km north to south, less east to west away from the equator. */
export const TRAVEL_GRID = 0.05;

export function snapToGrid(lat: number, lng: number): { lat: number; lng: number } {
  const snap = (n: number) => Math.round(Math.round(n / TRAVEL_GRID) * TRAVEL_GRID * 1000) / 1000;
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return { lat: snap(Math.max(-85, Math.min(85, lat))), lng: snap(wrapped) };
}

/** Travel moves per person per day in production (src/profile/location-limit.ts). */
export const TRAVEL_CHANGES_PER_DAY = 12;
