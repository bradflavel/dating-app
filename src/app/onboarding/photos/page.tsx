import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { listPhotos } from "@/photos/data";
import { MAX_PHOTOS } from "@/photos/limits";
import { guardStep } from "@/profile/guard";
import { StepHeader } from "../step-header";
import { PhotosManager } from "./photos-manager";

export const metadata: Metadata = { title: "Your photos" };

export default function PhotosPage() {
  return (
    <>
      <StepHeader
        step={2}
        title="Your photos"
        subtitle={`Add up to ${MAX_PHOTOS}. Your first photo is your main photo.`}
      />
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <PhotosStep />
      </Suspense>
    </>
  );
}

async function PhotosStep() {
  const user = await requireUser();
  const { editing } = await guardStep(user.id, "photos");
  const photos = await listPhotos(user.id);
  return <PhotosManager photos={photos.map((p) => ({ id: p.id }))} editing={editing} />;
}
