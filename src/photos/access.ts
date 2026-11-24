/**
 * Who can see whose photos. The one place this rule lives (ADR 0019); the /photos route
 * and every page that lists photos go through it.
 *
 * For now only the owner can. Phase 4 widens this to people shown each other in
 * Discover, and Phase 5 narrows it again for blocks.
 */
export function canViewPhotos(viewerId: string, ownerId: string): boolean {
  return viewerId === ownerId;
}
