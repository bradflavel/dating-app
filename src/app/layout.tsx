import type { Metadata, Viewport } from "next";
import { ServiceWorker } from "@/components/notify/service-worker";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { APP_DESCRIPTION, APP_NAME } from "@/config/app";
import "./globals.css";

// Fonts match the Figma type styles (docs/adr/0011-design-system.md).
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#e11d48",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // On Android, the on-screen keyboard shrinks the page instead of covering it, so
  // pinned bars (like the chat's message box) stay visible above it.
  interactiveWidget: "resizes-content",
  // Also in globals.css; as a meta tag it applies before the stylesheet loads.
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${fraunces.variable} h-full antialiased`}>
      {/* viewportFit "cover" lets the page use the whole screen on phones with a notch, so
          the body keeps content out from under the status bar and home indicator. */}
      <body className="flex min-h-full flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
