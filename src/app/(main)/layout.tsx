import { AppNav } from "./app-nav";

/** Signed-in screens with the bottom tab bar (Figma "Tab bar"). */
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-1 flex-col pb-24">{children}</div>
      <AppNav />
    </>
  );
}
