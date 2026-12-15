import type { ReactNode } from "react";
import { LegalLinks } from "@/components/auth/legal-links";
import { WindowDragRegion } from "@/components/landing/window-drag-region";

export function OnboardingFrame({
  children,
  footer,
}: {
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}) {
  return (
    <main
      className="flex h-svh flex-col items-center bg-background px-6 text-foreground"
      data-design="onboarding"
    >
      <WindowDragRegion />
      <section className="flex flex-1 items-center justify-center pb-10">
        <div className="flex w-95 flex-col items-start gap-7">{children}</div>
      </section>
      <div className="flex flex-col items-center gap-2.5 pb-6">
        {footer}
        <LegalLinks />
      </div>
    </main>
  );
}
