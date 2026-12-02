import type { ReactNode } from "react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";

export function LandingShell({
  backdrop = <NewTabBackdrop background={null} />,
  children,
}: {
  readonly backdrop?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <main
      className="relative isolate flex min-h-svh flex-col bg-panel text-foreground"
      data-landing
    >
      {backdrop === null ? null : (
        <div className="absolute inset-x-0 top-0 h-svh">{backdrop}</div>
      )}
      <div aria-hidden className="titlebar absolute inset-x-0 top-0 h-10" />
      <div className="relative flex flex-1 flex-col px-6 sm:px-10">
        {children}
        <LandingFooter />
      </div>
    </main>
  );
}
