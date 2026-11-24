# 0007. Profile photo storage on Vercel Blob

- **Status:** Superseded by [0019](0019-private-photos-processed-on-the-server.md)
- **Date:** 2026-11-22

## Context

Profiles need several photos each. Uploads must not pass through serverless functions (body size limits, cost), and photos must not be publicly listable.

## Options considered

1. **Store images in Postgres.** Simple, but it bloats the database and breaks Neon's free-tier storage. Ruled out.
2. **Vercel Blob.** Native to the hosting platform, supports direct client uploads with server-issued tokens, and has a CDN. Smaller ecosystem than S3.
3. **Cloudflare R2 / AWS S3.** Cheapest at scale (R2 has no egress fees) and very portable, but more setup (buckets, CORS, IAM/signing).

## Decision

I'm starting with **Vercel Blob** using client uploads authorized by a server route. That route checks the user is signed in, enforces file type and size limits, and caps photos per profile. Storage sits behind a small internal interface so switching to R2/S3 later only touches one module.

## Consequences

- Fast to implement, with uploads going directly from the phone to storage.
- Blob URLs are unguessable but public once known. Acceptable for profile photos that are shown to other users anyway, and deletion is supported when a user removes a photo or their account.
- Image moderation (nudity/abuse detection) is out of scope for v1 and handled through user reports. I'll revisit this before any real launch.
