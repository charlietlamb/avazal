import type { ReactNode } from "react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";

export function LandingShell({ children }: { readonly children: ReactNode }) {
  return (
    <main
      className="relative isolate flex min-h-svh flex-col bg-panel text-foreground"
      data-landing
    >
      <div className="absolute inset-x-0 top-0 h-svh">
        <NewTabBackdrop background={null} />
      </div>
      <div aria-hidden className="titlebar absolute inset-x-0 top-0 h-10" />
      <div className="relative flex flex-1 flex-col px-6 sm:px-10 lg:px-28">
        {children}
        <LandingFooter />
      </div>
    </main>
  );
}
