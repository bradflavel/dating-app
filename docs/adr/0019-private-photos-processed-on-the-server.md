# 0019. Private photos, processed on the server before they're stored

- **Status:** Accepted. Supersedes [0007](0007-photo-storage-vercel-blob.md).
- **Date:** 2026-11-24

## Context

[ADR 0007](0007-photo-storage-vercel-blob.md) planned profile photos on Vercel Blob, uploaded straight from the phone to storage with a server-issued token, stored publicly at unguessable URLs. Building it in Phase 3d showed two problems with that plan:

- **Photos carry hidden location data.** Phones usually embed EXIF metadata in each photo, often including the exact GPS position it was taken at, which for many profile photos is someone's home. A direct upload stores the original file untouched. That would quietly undo the ~1 km location rounding in [ADR 0018](0018-profile-data-location-and-consent.md): anyone who could see a photo could read the coordinates out of it.
- **Public URLs can't be taken back.** An unguessable URL works for anyone who has it, forever, until the file is deleted. Once blocking exists (Phase 5), someone who's been blocked could keep viewing photos they'd already loaded the links for.

Since ADR 0007 was written, Vercel Blob has also added **private stores**, whose files can only be read with the store's credentials.

## Options considered

1. **Direct uploads, stripping metadata in the browser.** Fast, but the browser is the user's device, so nothing done there can be trusted. A modified client could upload anything.
2. **Direct uploads, then a background job that strips metadata.** The original sits in storage for a while, and it needs a queue and clean-up. More moving parts for a worse guarantee.
3. **Upload through the server, process, then store privately.** Every stored file is re-encoded on the server. Requests are capped at 4.5 MB on Vercel, so the browser shrinks photos first.

## Decision

I chose option 3.

- **The browser shrinks each photo** to at most 2048 px before upload. A typical phone photo goes from 3–10 MB to well under the limit. This is for speed and the size cap only: nothing the browser does is trusted.
- **The server decides what's a photo.** It decodes the file with `sharp` and accepts only real JPEG, PNG or WebP images, judged by their contents, not their name or claimed type. It also refuses files over 4 MB, images under 400 px, and images that decode to over 50 megapixels (a "decompression bomb").
- **Every stored file is re-encoded from pixels**, as WebP at two sizes (1600 px and 480 px). EXIF, XMP and colour profiles are never copied, so GPS coordinates, the phone model and timestamps can't survive. The phone's orientation is applied to the pixels first, so photos stay upright. The original upload is never stored.
- **Storage is a private Vercel Blob store** in Sydney, reached with short-lived OIDC credentials that Vercel issues to each deployment rather than a long-lived storage token, so there's no storage secret to leak or rotate. It sits behind a small interface (`src/photos/storage.ts`), so moving to S3 or R2 later only touches one file. Files are named by a random photo id, never the user's id.
- **Photos are served by the app's own route** (`/photos/[id]/[size]`), which checks the signed-in viewer against one rule in `src/photos/access.ts`. For now only the owner can see their photos. Phase 4 widens that to people shown each other in Discover, and Phase 5 narrows it for blocks. Missing and forbidden photos both return 404, so the route can't be used to find out which photos exist. Responses may only be cached by the viewer's own browser (`Cache-Control: private`).
- **Rules live in the data layer** and run in a transaction that locks the profile row: 1 to 6 photos, no removing your only photo, and positions kept in order with no gaps. Racing uploads can't get past the limit.
- **Photos are onboarding step 2**, after "About you". People who finished onboarding before this step existed are asked to add a photo the next time they open the app.

## Consequences

- Uploads cost a function invocation and some CPU for image processing. That's fine at this scale, and the reason every stored file is safe.
- Serving through a route means every photo view is a function call rather than a CDN hit. Thumbnails are small and the browser caches them, but if this becomes expensive, short-lived signed links from Vercel Blob are the next step. They'd still be issued only after the same access check.
- Next's image optimiser can't be used for these photos, because it fetches images without the viewer's session. That's why they're resized on upload instead.
- Deleting an account deletes its photo records, but the database can't reach blob storage, so the files themselves need deleting by the app. There's no account deletion feature yet. When it's built, it must delete the files too, and a periodic clean-up of files with no record is a good backstop. Both are on the roadmap.
- Image moderation is still out of scope for v1 and handled through reports in Phase 5, as ADR 0007 said.
- Upload rate limiting (beyond the six-photo cap) is part of Phase 7's rate limiting work.

## Update (2026-11-25): previews can't change production's files

Preview deployments share production's Blob store, and since [ADR 0016](0016-database-access-and-migrations.md)'s preview branching, their database starts as a copy of production's. So a preview lists production's photo records, and removing demo profiles or a photo on a preview deleted the files that production's records still point to. I found this when demo photos stopped loading on a preview.

I considered a separate Blob store for previews. That would make every photo copied from production unreadable on previews, so I chose to keep one store and make previews read-only towards production's files instead:

- **On previews, writes and deletes go under a `previews/` prefix**, and reads try the preview's copy first, then production's (`previewSafe` in `src/photos/storage.ts`). Production is unchanged.
- **Files already deleted can't be recovered.** Profiles whose photos were removed this way need new photos. For demo profiles, that means removing and recreating them at `/demo`.
- **Preview files are never cleaned up automatically.** They're small and few, and the periodic clean-up of files with no record (see Consequences) should cover the `previews/` prefix too.
