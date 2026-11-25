"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageIcon, SparklesIcon, UserIcon } from "@/components/icons";

// "Likes" (who liked you) joins with Premium in Phase 6, so there are no dead tabs.
const TABS = [
  { href: "/discover", label: "Discover", Icon: SparklesIcon },
  { href: "/chats", label: "Chats", Icon: MessageIcon },
  { href: "/home", label: "Profile", Icon: UserIcon },
] as const;

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="bg-surface border-border fixed inset-x-0 bottom-0 border-t pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-md justify-around">
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-20 flex-col items-center gap-1 px-4 py-2.5 text-xs font-semibold ${active ? "text-fg-brand" : "text-fg-muted"}`}
              >
                <Icon size={22} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
