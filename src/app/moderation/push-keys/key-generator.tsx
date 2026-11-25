"use client";
import { useState } from "react";
import { makePushKeys } from "@/push/make-keys";

export function KeyGenerator() {
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (name: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(name);
  };

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={async () => {
          setKeys(await makePushKeys());
          setCopied(null);
        }}
        className="bg-brand text-on-brand rounded-full px-6 py-3 text-base font-semibold"
      >
        {keys ? "Make different keys" : "Make keys"}
      </button>
      {keys &&
        (
          [
            ["VAPID_PUBLIC_KEY", keys.publicKey, "Plain text"],
            ["VAPID_PRIVATE_KEY", keys.privateKey, "Secret"],
          ] as const
        ).map(([name, value, kind]) => (
          <div
            key={name}
            className="bg-surface border-border flex flex-col gap-2 rounded-xl border p-4"
          >
            <p className="text-label-s text-fg font-semibold">
              {name} <span className="text-fg-subtle font-normal">({kind})</span>
            </p>
            <code className="text-body-s text-fg-muted break-all">{value}</code>
            <button
              type="button"
              onClick={() => void copy(name, value)}
              className="border-border text-fg w-fit rounded-full border px-3.5 py-1.5 text-sm font-semibold"
            >
              {copied === name ? "Copied" : "Copy"}
            </button>
          </div>
        ))}
    </div>
  );
}
