"use client";

type Props = {
  pending: boolean;
  children: React.ReactNode;
  pendingLabel?: string;
  disabled?: boolean;
};

/** Full-width primary button (Figma "Button / Primary / Large"). */
export function SubmitButton({ pending, children, pendingLabel = "Saving…", disabled }: Props) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="bg-brand text-on-brand w-full rounded-full px-6 py-3.5 text-base font-semibold transition-opacity disabled:opacity-60"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
