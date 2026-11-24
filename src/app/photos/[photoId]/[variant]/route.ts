import { z } from "zod";
import { getCurrentUser } from "@/auth/session";
import { getPhotoFile } from "@/photos/data";
import { PHOTO_VARIANTS } from "@/photos/limits";

/**
 * Serves a photo from private storage (ADR 0019), after checking the signed-in viewer may
 * see it (src/photos/access.ts). Missing and forbidden photos get the same 404, so the
 * response can't be used to discover which photo ids exist.
 */
const params = z.object({ photoId: z.uuid(), variant: z.enum(PHOTO_VARIANTS) });

export async function GET(_: Request, ctx: RouteContext<"/photos/[photoId]/[variant]">) {
  const parsed = params.safeParse(await ctx.params);
  if (!parsed.success) return new Response("Not found", { status: 404 });

  const viewer = await getCurrentUser();
  if (!viewer) return new Response("Sign in to see photos", { status: 401 });

  const file = await getPhotoFile(
    { id: viewer.id, email: viewer.email },
    parsed.data.photoId,
    parsed.data.variant,
  );
  if (!file) return new Response("Not found", { status: 404 });

  return new Response(file.body, {
    headers: {
      "Content-Type": "image/webp",
      // Only the viewer's own browser may cache it, never a shared cache or CDN.
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": "inline",
    },
  });
}
