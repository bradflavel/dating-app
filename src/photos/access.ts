import "server-only";
import { canSeeProfile, type Viewer } from "@/discovery/data";
import { isModerator } from "@/moderation/moderators";
import { hasBeenReported } from "@/moderation/data";

/**
 * Who can see whose photos. The one place this rule lives (ADR 0019, ADR 0020); the
 * /photos route goes through it.
 *
 * Your own photos, the photos of anyone you can currently see in Discover (which is
 * mutual: they can see yours too), and your matches' photos (ADR 0022), never across a
 * block or suspension (ADR 0024). The Discover rule already hides demo profiles from
 * non-testers. Moderators can also see the photos of anyone with an open report, or one
 * resolved in the last 30 days, to judge reports about photos.
 */
export async function canViewPhotos(viewer: Viewer, ownerId: string): Promise<boolean> {
  if (viewer.id === ownerId) return true;
  if (await canSeeProfile(viewer, ownerId)) return true;
  return isModerator(viewer.email) && hasBeenReported(ownerId);
}
