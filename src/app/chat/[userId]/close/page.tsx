import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { openConversation } from "@/chat/data";
import { ChevronLeftIcon } from "@/components/icons";
import { CloseForm } from "./close-form";

export const metadata: Metadata = { title: "Close chat" };

export default function CloseChatPage({ params }: PageProps<"/chat/[userId]/close">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Close params={params} />
      </Suspense>
    </main>
  );
}

async function Close({ params }: { params: PageProps<"/chat/[userId]/close">["params"] }) {
  const { userId } = await params;
  const user = await requireUser();
  const convo = await openConversation({ id: user.id, email: user.email }, userId);
  if (!convo) {
    return (
      <div className="flex flex-col gap-3 py-10 text-center">
        <h1 className="text-heading-m text-fg font-semibold">This chat has already ended</h1>
        <Link href="/chats" className="text-fg-brand text-body-m font-semibold">
          Back to chats
        </Link>
      </div>
    );
  }
  const name = convo.other.firstName;
  return (
    <>
      <Link
        href={`/chat/${userId}`}
        aria-label={`Back to your chat with ${name}`}
        className="text-fg -ml-2 w-fit p-2"
      >
        <ChevronLeftIcon size={24} />
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-l text-fg font-semibold">Close politely</h1>
        <p className="text-body-m text-fg-muted">
          {name} gets your message and knows the chat has ended, instead of wondering why you went
          quiet. You won&rsquo;t see each other in Discover. Choose what to say:
        </p>
      </div>
      <CloseForm otherId={userId} />
      <p className="text-body-s text-fg-muted">
        If something&rsquo;s wrong, use Report or Block from the chat&rsquo;s ⋯ menu instead. They
        aren&rsquo;t told.
      </p>
    </>
  );
}
