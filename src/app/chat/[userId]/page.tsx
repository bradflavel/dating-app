import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { latestClosure } from "@/chat/closure";
import { openConversation, type ChatMessage } from "@/chat/data";
import { getContactDetails } from "@/contacts/data";
import { CONTACTS } from "@/contacts/options";
import { CHAT_REFRESH_SECONDS, MAX_ACTIVE_CHATS } from "@/chat/options";
import { ChatTime } from "@/components/chat/chat-time";
import { MessageBubble } from "@/components/chat/message-bubble";
import { ChatShell } from "@/components/chat/chat-shell";
import { Composer } from "@/components/chat/composer";
import { ShareContact } from "@/components/chat/share-contact";
import { LiveRefresh } from "@/components/chat/live-refresh";
import { liveChannel } from "@/realtime/server";
import { ScrollToLatest } from "@/components/chat/scroll-to-latest";
import { TurnBanner } from "@/components/chat/turn-banner";
import { SafetyMenu } from "@/components/safety/safety-menu";
import { ChevronLeftIcon, MessageIcon } from "@/components/icons";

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
  if (!convo) return <ChatUnavailable closure={await latestClosure(user.id, userId)} />;
  const { other, messages, suggestions, turn } = convo;
  const contacts = messages.length > 0 ? await getContactDetails(user.id) : [];
  const name = other.firstName;

  // Busy notes sit in the timeline next to the messages, in time order.
  const timeline = [
    ...messages.map((m) => ({ kind: "message" as const, at: m.createdAt, message: m })),
    ...convo.busy.map((b) => ({ kind: "busy" as const, at: b.at, mine: b.mine })),
  ].sort((x, y) => x.at.getTime() - y.at.getTime());

  const bannerState =
    turn.kind === "mine"
      ? turn.busy
        ? "i-am-busy"
        : turn.nudge
          ? "nudge"
          : null
      : turn.kind === "theirs" && turn.busy
        ? "they-are-busy"
        : null;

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
        <span className="flex flex-col">
          <span className="text-heading-s text-fg font-semibold">
            {other.firstName}
            {other.isDemo && (
              <span className="bg-premium-subtle text-fg-premium ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-semibold">
                Demo
              </span>
            )}
          </span>
          {turn.kind !== "none" && (
            <span
              className={`text-caption ${turn.kind === "mine" ? "text-fg-brand font-semibold" : "text-fg-subtle"}`}
            >
              {turn.kind === "mine" ? "Your turn" : `${name}'s turn`}
            </span>
          )}
        </span>
      </Link>
      <SafetyMenu
        userId={other.userId}
        name={other.firstName}
        matched
        after="chats"
        closeHref={turn.kind === "none" ? undefined : `/chat/${other.userId}/close`}
        className="text-fg ml-auto"
      />
    </header>
  );

  return (
    <ChatShell
      header={header}
      composer={
        <>
          {bannerState && turn.kind !== "none" && (
            <div className="px-4 pt-3">
              <TurnBanner
                otherId={other.userId}
                name={name}
                state={bannerState}
                daysLeft={turn.daysLeft}
                daysWaiting={turn.daysWaiting}
                canSayBusy={convo.canSayBusy}
              />
            </div>
          )}
          {convo.atChatLimit ? (
            <ChatLimit />
          ) : (
            <Composer
              otherId={other.userId}
              name={other.firstName}
              isOpener={messages.length === 0}
              suggestions={suggestions}
              share={
                messages.length > 0 && (
                  <ShareContact
                    otherId={other.userId}
                    name={other.firstName}
                    allowed={convo.canShareContact}
                    contacts={contacts}
                  />
                )
              }
            />
          )}
        </>
      }
    >
      <ol
        className="flex min-h-full flex-col gap-2 px-4 py-4"
        aria-label={`Messages with ${other.firstName}`}
      >
        {messages.length === 0 &&
          (convo.atChatLimit ? (
            <li className="my-auto flex flex-col items-center gap-3 px-6 text-center">
              <span className="bg-premium-subtle text-fg-premium flex size-14 items-center justify-center rounded-full">
                <MessageIcon size={26} />
              </span>
              <p className="text-heading-s text-fg font-semibold">
                You have {MAX_ACTIVE_CHATS} chats going
              </p>
              <p className="text-body-m text-fg-muted">
                That&rsquo;s the most at once, so every chat gets real attention. To start one with{" "}
                {other.firstName}, close one of your others politely first. Your match with{" "}
                {other.firstName} stays here until then.
              </p>
            </li>
          ) : (
            <li className="text-body-s text-fg-muted my-auto px-6 text-center">
              You and {other.firstName} matched. Say something about their profile: openers need at
              least 20 characters, so they&rsquo;re never just &ldquo;hey&rdquo;.
            </li>
          ))}
        {timeline.map((item) =>
          item.kind === "busy" ? (
            <li
              key={`busy-${item.mine}`}
              className="text-caption text-fg-subtle self-center px-3 py-1 text-center"
            >
              {item.mine ? "You said you're busy this week" : `${name} said they're busy this week`}
            </li>
          ) : (
            <li
              key={item.message.id}
              className={`flex max-w-[80%] flex-col gap-0.5 ${item.message.mine ? "items-end self-end" : "items-start self-start"}`}
            >
              <MessageBubble
                id={item.message.id}
                body={
                  item.message.contact
                    ? CONTACTS[item.message.contact.kind].show(item.message.contact.value)
                    : item.message.body
                }
                mine={item.message.mine}
                otherId={other.userId}
                className={`text-body-m rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap ${item.message.mine ? "bg-brand text-on-brand rounded-br-md" : "bg-surface text-fg border-border rounded-bl-md border"}`}
              >
                <span className="sr-only">
                  {item.message.mine ? "You: " : `${other.firstName}: `}
                </span>
                {item.message.contact ? (
                  <ContactCard contact={item.message.contact} mine={item.message.mine} />
                ) : (
                  item.message.body
                )}
              </MessageBubble>
              <span className="text-caption text-fg-subtle px-1">
                <ChatTime iso={item.message.createdAt.toISOString()} style="time" />
              </span>
            </li>
          ),
        )}
      </ol>
      <ScrollToLatest count={messages.length} />
      <LiveRefresh seconds={CHAT_REFRESH_SECONDS} channel={liveChannel(user.id)} />
    </ChatShell>
  );
}

/**
 * A shared contact (ADR 0040): which app, the handle or number, and a link that opens it.
 * The link is built from the checked value, never taken as a URL from anyone.
 */
function ContactCard({
  contact,
  mine,
}: {
  contact: NonNullable<ChatMessage["contact"]>;
  mine: boolean;
}) {
  const info = CONTACTS[contact.kind];
  const href = info.link(contact.value);
  return (
    <span className="flex min-w-44 flex-col gap-1.5 py-1">
      <span className={`text-caption ${mine ? "opacity-80" : "text-fg-muted"}`}>
        {mine ? `You shared your ${info.label}` : `Shared their ${info.label}`}
      </span>
      <span className="text-base font-semibold">{info.show(contact.value)}</span>
      <a
        href={href}
        {...(href.startsWith("https:") && { target: "_blank", rel: "noopener noreferrer" })}
        className={`mt-1 rounded-full px-4 py-2 text-center text-sm font-semibold ${mine ? "bg-white/20" : "bg-brand text-on-brand"}`}
      >
        {contact.kind === "phone" ? "Call" : `Open ${info.app}`}
      </a>
    </span>
  );
}

/**
 * Shown for any chat that can't be opened. If it closed (ADR 0025), it says how, since
 * closing is meant to be seen. Otherwise (unmatched, blocked, never matched) it says the
 * same thing every time, so it doesn't reveal which.
 */
/** In place of the message box when starting another chat would go over the limit. */
function ChatLimit() {
  return (
    <div className="border-border bg-canvas border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <Link
        href="/chats"
        className="bg-brand text-on-brand block rounded-full px-6 py-3.5 text-center text-base font-semibold"
      >
        Choose a chat to close
      </Link>
    </div>
  );
}

function ChatUnavailable({ closure }: { closure: Awaited<ReturnType<typeof latestClosure>> }) {
  const name = closure?.firstName;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-6 py-16 text-center">
      <h1 className="text-heading-m text-fg font-semibold">This chat has ended</h1>
      {closure?.kind === "they-closed" ? (
        <>
          <p className="text-body-m text-fg-muted">{name} closed the chat with a message:</p>
          <blockquote className="bg-subtle text-body-m text-fg rounded-xl p-4">
            &ldquo;{closure.message}&rdquo;
          </blockquote>
        </>
      ) : closure?.kind === "they-timed-out" ? (
        <p className="text-body-m text-fg-muted">
          {name} didn&rsquo;t reply within a week, so the chat closed. It happens, and it&rsquo;s
          not a reflection on you.
        </p>
      ) : closure?.kind === "i-timed-out" ? (
        <p className="text-body-m text-fg-muted">
          You didn&rsquo;t reply to {name} within a week, so the chat closed and they were told.
        </p>
      ) : (
        <p className="text-body-m text-fg-muted">
          The match ended, or this chat isn&rsquo;t available. If something about it worried you,
          you can still report it from Safety on your profile.
        </p>
      )}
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
