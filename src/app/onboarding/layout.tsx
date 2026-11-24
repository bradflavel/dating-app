export default function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-6 pt-6 pb-10">
      {children}
    </main>
  );
}
