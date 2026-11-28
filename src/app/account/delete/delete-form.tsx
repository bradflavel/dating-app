"use client";
import { useActionState, useState } from "react";
import { deleteMyAccount, type DeleteResult } from "@/account/actions";

export function DeleteForm({ word }: { word: string }) {
  const [state, action, pending] = useActionState<DeleteResult, FormData>(deleteMyAccount, {});
  const [typed, setTyped] = useState("");
  const ready = typed.trim().toLowerCase() === word;
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="confirm" className="text-body-m text-fg font-semibold">
        Type &ldquo;{word}&rdquo; to confirm
      </label>
      <input
        id="confirm"
        name="confirm"
        autoComplete="off"
        autoCapitalize="none"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="bg-muted text-fg rounded-xl px-4 py-3"
      />
      {state.error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={!ready || pending}
        className="bg-danger-subtle text-fg-danger border-fg-danger rounded-full border px-6 py-3.5 text-base font-semibold disabled:opacity-50"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
