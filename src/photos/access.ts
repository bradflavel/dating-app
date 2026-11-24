import "server-only";
import { canSeeProfile, type Viewer } from "@/discovery/data";

/**
 * Who can see whose photos. The one place this rule lives (ADR 0019, ADR 0020); the
 * /photos route goes through it.
 *
 * Your own photos, the photos of anyone you can currently see in Discover (which is
 * mutual: they can see yours too), and your matches' photos (ADR 0022). Phase 5 removes
 * blocked people. The Discover rule already hides demo profiles from non-testers.
 */
export async function canViewPhotos(viewer: Viewer, ownerId: string): Promise<boolean> {
  if (viewer.id === ownerId) return true;
  return canSeeProfile(viewer, ownerId);
}
