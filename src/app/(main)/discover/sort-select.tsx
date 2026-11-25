"use client";
import { useRouter } from "next/navigation";

/** Sort picker. Changing it reloads Discover with the new order from the server. */
export function SortSelect({
  value,
  options,
}: {
  value: string;
  options: readonly { value: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <label className="text-body-s flex shrink-0 items-center">
      {/* The choice reads on its own ("Most in common"); the label is for screen readers. */}
      <span className="sr-only">Sort by</span>
      <select
        value={value}
        onChange={(e) => router.push(`/discover?sort=${e.target.value}`, { scroll: false })}
        className="text-fg bg-transparent font-semibold"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
