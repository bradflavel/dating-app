"use client";
import { useRef, useState, useTransition } from "react";
import { addGagPhotoAction, createGag, deleteGag, type GagResult } from "@/demo/gag-actions";
import { MAX_PHOTOS } from "@/photos/limits";
import { prepareForUpload } from "@/photos/prepare";

type Disguise = { id: string; firstName: string; age: number; photoIds: string[] };

const input =
  "bg-surface text-fg text-body-m border-border focus:border-border-brand rounded-md border px-4 py-3 outline-none";

/** Make the disguises: one photo to start, more added one at a time (uploads are capped). */
export function GagMaker({ disguises, max }: { disguises: Disguise[]; max: number }) {
  const [result, setResult] = useState<GagResult>({});
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const withPhoto = async (file: File, extra: Record<string, string> = {}) => {
    const fd = new FormData();
    fd.append("photo", await prepareForUpload(file), "photo.jpg");
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return fd;
  };

  return (
    <div className="flex flex-col gap-5">
      <form
        ref={form}
        className="bg-subtle flex flex-col gap-3 rounded-xl p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const file = data.get("photoFile");
          if (!(file instanceof File) || file.size === 0) {
            setResult({ error: "Choose her first photo." });
            return;
          }
          startTransition(async () => {
            const fd = await withPhoto(file, {
              firstName: String(data.get("firstName")),
              age: String(data.get("age")),
              km: String(data.get("km")),
              bio: String(data.get("bio")),
            });
            const r = await createGag(fd);
            setResult(r);
            if (!r.error) form.current?.reset();
          });
        }}
      >
        <p className="text-heading-s text-fg font-semibold">New disguise</p>
        <input name="firstName" placeholder="First name" required className={input} />
        <div className="flex gap-3">
          <input
            name="age"
            type="number"
            min={18}
            max={99}
            placeholder="Age"
            required
            className={`${input} w-1/2`}
          />
          <input
            name="km"
            type="number"
            min={1}
            max={100}
            placeholder="km away"
            required
            className={`${input} w-1/2`}
          />
        </div>
        <textarea name="bio" rows={3} maxLength={500} placeholder="Bio" className={input} />
        <label className="text-body-s text-fg-muted flex flex-col gap-1">
          First photo
          <input name="photoFile" type="file" accept="image/*" required />
        </label>
        <button
          type="submit"
          disabled={pending || disguises.length >= max}
          className="bg-brand text-on-brand rounded-full px-6 py-3 font-semibold disabled:opacity-60"
        >
          {pending ? "Working…" : "Create her"}
        </button>
      </form>

      {result.message && (
        <p role="status" className="text-body-s text-fg-success">
          {result.message}
        </p>
      )}
      {result.error && (
        <p role="alert" className="text-body-s text-fg-danger">
          {result.error}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {disguises.map((d) => (
          <li key={d.id} className="border-border flex flex-col gap-3 rounded-xl border p-4">
            <p className="text-fg font-semibold">
              {d.firstName}, {d.age}
            </p>
            <div className="flex flex-wrap gap-2">
              {d.photoIds.map((id) => (
                // Served by the authenticated /photos route, so not next/image (ADR 0019).
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={id}
                  src={`/photos/${id}/thumb`}
                  alt=""
                  className="bg-muted size-16 rounded-lg object-cover"
                />
              ))}
            </div>
            <div className="flex items-center justify-between gap-3">
              {d.photoIds.length < MAX_PHOTOS ? (
                <label className="text-fg-brand text-body-s cursor-pointer font-semibold">
                  Add photo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={pending}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (!file) return;
                      startTransition(async () =>
                        setResult(await addGagPhotoAction(d.id, await withPhoto(file))),
                      );
                    }}
                  />
                </label>
              ) : (
                <span className="text-body-s text-fg-muted">{MAX_PHOTOS} photos</span>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(`Delete ${d.firstName}?`)) {
                    startTransition(async () => setResult(await deleteGag(d.id)));
                  }
                }}
                className="text-fg-danger text-body-s font-semibold"
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
