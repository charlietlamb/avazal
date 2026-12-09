import type { ReactNode } from "react";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingShell } from "@/components/landing/landing-shell";

export function LandingFrame({
  title,
  body,
  children,
}: {
  readonly title: string;
  readonly body?: string | null;
  readonly children?: ReactNode;
}) {
  return (
    <LandingShell>
      <LandingHero
        body={body}
        className="flex-1 justify-center py-16"
        title={title}
      >
        {children}
      </LandingHero>
    </LandingShell>
  );
}
