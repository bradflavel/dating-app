import type { InputHTMLAttributes, ReactNode } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  suffix?: string;
};

/** Labelled text input with hint and error (Figma "Input"). */
export function Field({ name, label, hint, error, suffix, className, ...input }: FieldProps) {
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={name} className="text-label-s text-fg-muted font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`bg-surface text-fg text-body-m border-border focus:border-border-brand aria-invalid:border-fg-danger h-13 w-full rounded-md border px-4 outline-none focus:border-2 ${className ?? ""}`}
          {...input}
        />
        {suffix && (
          <span className="text-fg-subtle text-body-m pointer-events-none absolute top-1/2 right-4 -translate-y-1/2">
            {suffix}
          </span>
        )}
      </div>
      {hint && (
        <p id={`${name}-hint`} className="text-body-s text-fg-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}
    </div>
  );
}
