import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";

const DEFAULT_BACKDROP = <NewTabBackdrop background={null} />;

export function LandingShell({
  backdrop = DEFAULT_BACKDROP,
  backdropClassName = "h-svh",
  children,
}: {
  readonly backdrop?: ReactNode;
  readonly backdropClassName?: string;
  readonly children: ReactNode;
}) {
  const backed = backdrop !== null;
  return (
    <main
      className="relative isolate flex min-h-svh flex-col bg-panel text-foreground"
      data-landing
    >
      {backed ? (
        <div className={cn("absolute inset-x-0 top-0", backdropClassName)}>
          {backdrop}
        </div>
      ) : null}
      <div aria-hidden className="titlebar absolute inset-x-0 top-0 h-10" />
      <SiteHeader />
      <div className="relative mx-auto flex w-full max-w-360 flex-1 flex-col px-6 sm:px-10">
        {children}
        <LandingFooter />
      </div>
    </main>
  );
}
