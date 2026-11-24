import "server-only";
import { isVisibleTo, type Viewer } from "@/discovery/data";

/**
 * Who can see whose photos. The one place this rule lives (ADR 0019, ADR 0020); the
 * /photos route goes through it.
 *
 * Your own photos, and the photos of anyone you can currently see in Discover (which is
 * mutual: they can see yours too). Phase 4c adds matches, and Phase 5 removes blocked
 * people. The Discover rule already hides demo profiles from anyone who isn't a tester.
 */
export async function canViewPhotos(viewer: Viewer, ownerId: string): Promise<boolean> {
  if (viewer.id === ownerId) return true;
  return isVisibleTo(viewer, ownerId);
}
