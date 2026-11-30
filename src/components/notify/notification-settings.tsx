"use client";
import { useEffect, useState, useTransition } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { sendTestPush, turnOffPush, turnOnPush } from "@/push/actions";

type State =
  | "loading"
  | "install-ios" // iPhone/iPad in a browser tab: notifications need the Home Screen app
  | "unsupported"
  | "not-set-up" // the server has no push keys
  | "blocked"
  | "off"
  | "on";

/** The event Chrome and Edge fire when the app can be installed. */
type InstallPrompt = Event & { prompt: () => Promise<void> };

/** Whether a subscription was made with this signing key. */
function sameKey(current: ArrayBuffer | null, expected: Uint8Array): boolean {
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === expected.length && bytes.every((b, i) => b === expected[i]);
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * Turn notifications on or off for this device (ADR 0026), with Home Screen help where
 * it's needed: on iPhone, web apps can only get notifications once added to the Home
 * Screen and opened from there.
 */
export function NotificationSettings({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<State>("loading");
  const [message, setMessage] = useState<string | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    void (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window;
      if (!supported) return setState(isIOS() && !isInstalled() ? "install-ios" : "unsupported");
      if (!publicKey) return setState("not-set-up");
      if (Notification.permission === "denied") return setState("blocked");
      const registration = await navigator.serviceWorker.ready;
      let existing = await registration.pushManager.getSubscription();
      if (existing && !sameKey(existing.options.applicationServerKey, keyBytes(publicKey))) {
        // Subscribed with another signing key (keys changed, or another version of the app
        // on this address): push services would refuse it, so subscribe again with ours.
        await existing.unsubscribe();
        existing =
          Notification.permission === "granted"
            ? await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: keyBytes(publicKey),
              })
            : null;
      }
      if (existing) {
        // Re-save it, in case it was renewed or this device was used by someone else.
        await turnOnPush(existing.toJSON());
        return setState("on");
      }
      setState("off");
    })();
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [publicKey]);

  const turnOn = () =>
    startTransition(async () => {
      setMessage(null);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey!),
      });
      const result = await turnOnPush(subscription.toJSON());
      if (result.error) {
        await subscription.unsubscribe();
        setMessage(result.error);
        return;
      }
      setState("on");
    });

  const turnOff = () =>
    startTransition(async () => {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await turnOffPush(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setState("off");
      setMessage(null);
    });

  const test = () =>
    startTransition(async () => {
      const result = await sendTestPush();
      setMessage(result.error ?? "Sent. It should arrive in a few seconds.");
    });

  const button =
    "border-border text-fg bg-surface rounded-full border px-4 py-2 text-sm font-semibold disabled:opacity-60";

  return (
    <div className="bg-surface border-border flex flex-col gap-3 rounded-xl border p-5">
      {state === "loading" && <p className="text-body-s text-fg-muted">Checking…</p>}
      {state === "install-ios" && (
        <>
          <p className="text-body-m text-fg font-semibold">Add the app to your Home Screen</p>
          <p className="text-body-s text-fg-muted">
            On iPhone, notifications only work in the Home Screen app. In Safari, tap{" "}
            <span className="font-semibold">Share</span>, then{" "}
            <span className="font-semibold">Add to Home Screen</span>. Open the app from your Home
            Screen and come back here to turn them on.
          </p>
        </>
      )}
      {state === "unsupported" && (
        <p className="text-body-s text-fg-muted">
          This browser doesn&rsquo;t support notifications. Try Chrome, Edge, Firefox or Safari.
        </p>
      )}
      {state === "not-set-up" && (
        <p className="text-body-s text-fg-muted">Notifications aren&rsquo;t set up yet.</p>
      )}
      {state === "blocked" && (
        <p className="text-body-s text-fg-muted">
          Notifications are blocked for this app. Allow them in your device&rsquo;s settings, then
          come back here.
        </p>
      )}
      {(state === "off" || state === "on") && (
        <>
          <p className="text-body-m text-fg flex items-center gap-2 font-semibold">
            Notifications {state === "on" ? "on" : "off"} for this device
            <InfoTip id="notify-tip" label="About notifications">
              New messages, matches, reminders and closed chats. They never show what a message
              says.
            </InfoTip>
          </p>
          <div className="flex flex-wrap gap-2">
            {state === "off" ? (
              <button
                type="button"
                onClick={turnOn}
                disabled={pending}
                className="bg-brand text-on-brand rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60"
              >
                Turn on notifications
              </button>
            ) : (
              <>
                <button type="button" onClick={test} disabled={pending} className={button}>
                  Send a test
                </button>
                <button type="button" onClick={turnOff} disabled={pending} className={button}>
                  Turn off
                </button>
              </>
            )}
          </div>
        </>
      )}
      {install && (
        <button
          type="button"
          onClick={() => void install.prompt().then(() => setInstall(null))}
          className={`${button} w-fit`}
        >
          Install the app
        </button>
      )}
      {message && (
        <p role="status" className="text-body-s text-fg-muted">
          {message}
        </p>
      )}
    </div>
  );
}
