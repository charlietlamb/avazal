import type { ReactNode } from "react";
import { LandingMark } from "@/components/landing/landing-mark";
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
      <section className="flex max-w-180 flex-1 flex-col items-start justify-center gap-11 py-16">
        <LandingMark />
        <div className="flex flex-col gap-4">
          <h1 className="text-balance font-display font-medium text-display-sm text-ink tracking-display-sm sm:text-display">
            {title}
          </h1>
          {body ? (
            <p className="max-w-140 text-pretty text-lead text-muted-foreground">
              {body}
            </p>
          ) : null}
        </div>
        {children}
      </section>
    </LandingShell>
  );
}
