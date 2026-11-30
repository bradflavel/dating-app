import { CheckIcon, HandWaveIcon, MessageIcon, ShieldIcon, SparklesIcon } from "@/components/icons";
import { APP_NAME } from "@/config/app";

/** Static part of the welcome screen (Figma: "01 Welcome"). Prerendered into the shell. */
export function WelcomeHero() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="text-caption text-fg-brand font-semibold tracking-wide uppercase">
          {APP_NAME}
        </p>
        <h1 className="font-display text-display-xl text-fg font-bold">
          Dating, done respectfully.
        </h1>
        <p className="text-body-l text-fg-muted">
          Real people and honest profiles. Messaging your matches is always free.
        </p>
      </div>
      <WelcomeVisual />
    </div>
  );
}

/** A small illustration: a profile card, two behind it, and a chat closing politely. */
function WelcomeVisual() {
  return (
    <div aria-hidden className="relative mx-auto h-72 w-full max-w-xs">
      <div className="absolute top-8 left-1 h-52 w-36 -rotate-8 rounded-3xl bg-linear-to-br from-[#a9cfc8] to-[#5d7fa6] shadow-md" />
      <div className="absolute top-8 right-1 h-52 w-36 rotate-8 rounded-3xl bg-linear-to-br from-[#f5cf96] to-[#d9785f] shadow-md" />
      <div className="absolute top-0 left-1/2 h-60 w-44 -translate-x-1/2 overflow-hidden rounded-3xl bg-linear-to-br from-[#f0a3b5] to-[#b9875a] shadow-xl">
        <span className="absolute top-8 left-6 size-20 rounded-full bg-white/25" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-black/70 to-transparent p-4 pt-12 text-white">
          <p className="text-lg font-semibold">Aroha, 29</p>
          <p className="text-xs opacity-90">About 15 km</p>
          <p className="flex items-center gap-1 text-xs">
            <SparklesIcon size={12} /> 2 shared interests
          </p>
        </div>
      </div>
      <p className="bg-surface text-fg absolute -right-1 bottom-0 flex max-w-44 items-start gap-1.5 rounded-2xl rounded-br-sm px-3 py-2 text-xs shadow-md">
        <HandWaveIcon size={14} className="text-fg-brand mt-0.5 shrink-0" />
        Lovely chatting, but I don&rsquo;t think we&rsquo;re a match. Good luck!
      </p>
      <p className="bg-surface text-fg absolute top-14 -left-2 flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md">
        <CheckIcon size={14} className="text-fg-success" /> You fit her preferences
      </p>
    </div>
  );
}

const POINTS = [
  {
    icon: SparklesIcon,
    title: "No hidden score",
    text: "Search the way you want, with a reason for everyone you see.",
  },
  {
    icon: MessageIcon,
    title: "No ghosting",
    text: "Chats show whose turn it is, and close politely when it's over.",
  },
  {
    icon: ShieldIcon,
    title: "Private by default",
    text: "Only rough distances, and your photos only reach people who can see you.",
  },
];

/** What's different about the app, under the sign-in button. */
export function WelcomePoints() {
  return (
    <ul className="flex flex-col gap-4">
      {POINTS.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex gap-3">
          <span className="bg-brand-subtle text-fg-brand flex size-10 shrink-0 items-center justify-center rounded-full">
            <Icon size={20} />
          </span>
          <span className="flex flex-col">
            <span className="text-fg text-base font-semibold">{title}</span>
            <span className="text-body-s text-fg-muted">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
