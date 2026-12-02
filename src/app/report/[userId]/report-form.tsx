"use client";
import { useState } from "react";
import { useFormAction } from "@/components/ui/use-form-action";
import { report, type SafetyResult } from "@/safety/actions";
import { MAX_REPORT_DETAILS, REPORT_REASONS } from "@/safety/options";

export function ReportForm({ otherId, messageId }: { otherId: string; messageId?: string }) {
  const { state, pending, onSubmit } = useFormAction<SafetyResult>(report, {});
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <input type="hidden" name="otherId" value={otherId} />
      {messageId && <input type="hidden" name="messageId" value={messageId} />}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label-s text-fg-muted mb-2 font-semibold">What happened?</legend>
        {REPORT_REASONS.map((r) => (
          <label
            key={r.value}
            className="border-border bg-surface has-checked:border-border-brand has-checked:bg-brand-subtle has-focus-visible:ring-border-brand flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3.5 has-focus-visible:ring-2"
          >
            <input
              type="radio"
              name="reason"
              value={r.value}
              checked={reason === r.value}
              onChange={() => setReason(r.value)}
              className="accent-brand size-5"
            />
            <span className="text-body-m text-fg">{r.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-2">
        <label htmlFor="details" className="text-label-s text-fg-muted font-semibold">
          {reason === "other" ? "Tell us what happened" : "Anything else? (optional)"}
        </label>
        <textarea
          id="details"
          name="details"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={MAX_REPORT_DETAILS}
          rows={4}
          className="bg-surface text-fg text-body-m border-border focus:border-border-brand rounded-md border px-4 py-3 outline-none"
        />
        <p className="text-caption text-fg-subtle text-right">
          {details.length} / {MAX_REPORT_DETAILS}
        </p>
      </div>
      {state.error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || !reason}
        className="bg-brand text-on-brand rounded-full px-6 py-3.5 text-base font-semibold disabled:opacity-50"
      >
        {pending ? "Sending…" : "Report and block"}
      </button>
    </form>
  );
}
