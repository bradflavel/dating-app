import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { openConversation } from "@/chat/data";
import { CHAT_REFRESH_SECONDS } from "@/chat/options";
import { ChatTime } from "@/components/chat/chat-time";
import { ChatShell } from "@/components/chat/chat-shell";
import { Composer } from "@/components/chat/composer";
import { LiveRefresh } from "@/components/chat/live-refresh";
import { ScrollToLatest } from "@/components/chat/scroll-to-latest";
import { SafetyMenu } from "@/components/safety/safety-menu";
import { ChevronLeftIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Chat" };

export default function ChatPage({ params }: PageProps<"/chat/[userId]">) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<p className="text-body-m text-fg-muted p-6">Loading…</p>}>
        <Chat params={params} />
      </Suspense>
    </main>
  );
}

async function Chat({ params }: { params: PageProps<"/chat/[userId]">["params"] }) {
  const { userId } = await params;
  const user = await requireUser();
  // Only matches can see a conversation. Anything else (unmatched, blocked, or never
  // matched) gets the same page, so it doesn't reveal which.
  const convo = await openConversation({ id: user.id, email: user.email }, userId);
  if (!convo) return <ChatUnavailable />;
  const { other, messages, suggestions } = convo;

  const header = (
    <header className="border-border flex items-center gap-3 border-b px-3 py-2.5">
      <Link href="/chats" aria-label="Back to chats" className="text-fg -m-1 p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <Link href={`/people/${other.userId}`} className="flex items-center gap-3">
        {other.photoId ? (
          // Served by the authenticated /photos route, so not next/image (ADR 0019).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/photos/${other.photoId}/thumb`}
            alt=""
            className="bg-muted size-10 rounded-full object-cover"
          />
        ) : (
          <span className="bg-muted size-10 rounded-full" />
        )}
        <span className="text-heading-s text-fg font-semibold">
          {other.firstName}
          {other.isDemo && (
            <span className="bg-premium-subtle text-fg-premium ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-semibold">
              Demo
            </span>
          )}
        </span>
      </Link>
      <SafetyMenu
        userId={other.userId}
        name={other.firstName}
        matched
        after="chats"
        className="text-fg ml-auto"
      />
    </header>
  );

  return (
    <ChatShell
      header={header}
      composer={
        <Composer
          otherId={other.userId}
          name={other.firstName}
          isOpener={messages.length === 0}
          suggestions={suggestions}
        />
      }
    >
      <ol
        className="flex min-h-full flex-col gap-2 px-4 py-4"
        aria-label={`Messages with ${other.firstName}`}
      >
        {messages.length === 0 && (
          <li className="text-body-s text-fg-muted my-auto px-6 text-center">
            You and {other.firstName} matched. Say something about their profile: openers need at
            least 20 characters, so they&rsquo;re never just &ldquo;hey&rdquo;.
          </li>
        )}
        {messages.map((m) => (
          <li
            key={m.id}
            className={`flex max-w-[80%] flex-col gap-0.5 ${m.mine ? "items-end self-end" : "items-start self-start"}`}
          >
            <p
              className={`text-body-m rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap ${m.mine ? "bg-brand text-on-brand rounded-br-md" : "bg-surface text-fg border-border rounded-bl-md border"}`}
            >
              <span className="sr-only">{m.mine ? "You: " : `${other.firstName}: `}</span>
              {m.body}
            </p>
            <span className="text-caption text-fg-subtle px-1">
              <ChatTime iso={m.createdAt.toISOString()} style="time" />
            </span>
          </li>
        ))}
      </ol>
      <ScrollToLatest count={messages.length} />
      <LiveRefresh seconds={CHAT_REFRESH_SECONDS} />
    </ChatShell>
  );
}

function ChatUnavailable() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-6 py-16 text-center">
      <h1 className="text-heading-m text-fg font-semibold">This chat has ended</h1>
      <p className="text-body-m text-fg-muted">
        The match ended, or this chat isn&rsquo;t available. If something about it worried you, you
        can still report it from Safety on your profile.
      </p>
      <div className="flex justify-center gap-4 pt-2">
        <Link href="/chats" className="text-fg-brand text-body-m font-semibold">
          Back to chats
        </Link>
        <Link href="/safety" className="text-fg-brand text-body-m font-semibold">
          Safety
        </Link>
      </div>
    </div>
  );
}
