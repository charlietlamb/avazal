import type { ReactNode } from "react";
import { LandingShell } from "@/components/landing/landing-shell";

export function SharedCardShell({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <LandingShell>
      <section className="flex flex-1 flex-col items-center justify-center gap-4 py-16">
        {children}
      </section>
    </LandingShell>
  );
}
