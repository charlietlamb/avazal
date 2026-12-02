import type { ReactNode } from "react";
import { LandingShell } from "@/components/landing/landing-shell";

export function SharedCardShell({
  backdrop,
  children,
  footer,
}: {
  readonly backdrop?: ReactNode;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}) {
  return (
    <LandingShell backdrop={backdrop}>
      <section className="flex flex-1 flex-col items-center justify-center gap-4 py-16">
        {children}
      </section>
      {footer}
    </LandingShell>
  );
}
