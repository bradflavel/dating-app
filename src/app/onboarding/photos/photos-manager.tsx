"use client";
import Link from "next/link";
import { useState, useTransition, type ChangeEvent, type ReactNode } from "react";
import { deletePhoto, finishPhotos, reorderPhoto, uploadPhoto } from "@/photos/actions";
import { ACCEPTED_TYPES, MAX_PHOTOS, MIN_PHOTOS } from "@/photos/limits";
import { prepareForUpload } from "@/photos/prepare";

type Photo = { id: string };
type Result = { error?: string } | undefined;

/** Upload, reorder and remove photos (Figma "02 Onboarding / Photos"). */
export function PhotosManager({ photos, editing }: { photos: Photo[]; editing: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(key: string, task: () => Promise<Result>) {
    setError(null);
    setBusy(key);
    startTransition(async () => {
      const result = await task();
      if (result?.error) setError(result.error);
      setBusy(null);
    });
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so choosing the same file again still triggers a change
    if (!file) return;
    run("upload", async () => {
      const formData = new FormData();
      formData.append("photo", await prepareForUpload(file), "photo.jpg");
      return uploadPhoto(formData);
    });
  }

  function remove(photo: Photo) {
    if (!window.confirm("Remove this photo?")) return;
    run(photo.id, () => deletePhoto(photo.id));
  }

  const enough = photos.length >= MIN_PHOTOS;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <ul className="grid grid-cols-3 gap-3" aria-label="Your photos">
        {photos.map((photo, i) => {
          const n = i + 1;
          return (
            <li key={photo.id} className="flex flex-col gap-1.5">
              <div className="bg-muted relative aspect-3/4 overflow-hidden rounded-lg">
                {/* Not next/image: these come from an authenticated route, and the image
                    optimizer would fetch them without the viewer's session. They're
                    already resized on upload (ADR 0019). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/photos/${photo.id}/thumb`}
                  alt={i === 0 ? "Your main photo" : `Your photo ${n}`}
                  className={`size-full object-cover transition-opacity ${busy === photo.id ? "opacity-40" : ""}`}
                />
                {i === 0 && (
                  <span className="bg-brand text-on-brand absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-xs font-semibold">
                    Main
                  </span>
                )}
              </div>
              <div className="flex justify-between">
                <IconButton
                  label={`Move photo ${n} earlier`}
                  disabled={pending || i === 0}
                  onClick={() => run(photo.id, () => reorderPhoto(photo.id, i - 1))}
                >
                  ‹
                </IconButton>
                <IconButton
                  label={`Remove photo ${n}`}
                  disabled={pending || photos.length <= MIN_PHOTOS}
                  onClick={() => remove(photo)}
                >
                  ✕
                </IconButton>
                <IconButton
                  label={`Move photo ${n} later`}
                  disabled={pending || i === photos.length - 1}
                  onClick={() => run(photo.id, () => reorderPhoto(photo.id, i + 1))}
                >
                  ›
                </IconButton>
              </div>
            </li>
          );
        })}
        {photos.length < MAX_PHOTOS && (
          <li>
            <label className="border-border-strong text-fg-muted has-focus-visible:ring-border-brand flex aspect-3/4 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed has-focus-visible:ring-2 has-disabled:cursor-wait has-disabled:opacity-60">
              <input
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                onChange={onFile}
                disabled={pending}
                className="sr-only"
              />
              <span aria-hidden className="text-2xl leading-none">
                +
              </span>
              <span className="text-sm font-semibold">
                {busy === "upload" ? "Uploading…" : "Add photo"}
              </span>
            </label>
          </li>
        )}
      </ul>

      <p className="text-body-s text-fg-muted" aria-live="polite">
        {photos.length} of {MAX_PHOTOS} photos.
        {photos.length > 1 ? " Use the arrows to change the order." : ""}
      </p>

      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}

      <div className="bg-brand-subtle flex flex-col gap-2 rounded-lg p-4">
        <p className="text-body-m text-fg font-semibold">Hidden details are removed</p>
        <p className="text-body-s text-fg-muted">
          Photos can contain where and when they were taken. We remove all of that before saving,
          and your photos are never public: only signed-in people the app shows you to can see them.
        </p>
      </div>

      <div className="mt-auto pt-4">
        {editing ? (
          <Link
            href="/home"
            className="bg-brand text-on-brand block w-full rounded-full px-6 py-3.5 text-center text-base font-semibold"
          >
            Done
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => run("finish", finishPhotos)}
            disabled={pending || !enough}
            className="bg-brand text-on-brand w-full rounded-full px-6 py-3.5 text-base font-semibold transition-opacity disabled:opacity-60"
          >
            {busy === "finish" ? "Saving…" : "Continue"}
          </button>
        )}
      </div>
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="text-fg hover:bg-subtle flex size-9 items-center justify-center rounded-full text-lg leading-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}
