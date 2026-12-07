import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ReactNode } from "react";
import { LandingMark } from "@/components/landing/landing-mark";

export function StatusPage({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description?: string | null;
  readonly children: ReactNode;
}) {
  return (
    <main
      className="flex h-svh max-h-full w-full items-center justify-center bg-panel p-6 text-foreground"
      data-landing
    >
      <EmptyState className="gap-1.5" variant="sheet">
        <EmptyState.Icon>
          <LandingMark className="mb-4 size-6 text-ink" />
        </EmptyState.Icon>
        <EmptyState.Title>{title}</EmptyState.Title>
        {description ? (
          <EmptyState.Description>{description}</EmptyState.Description>
        ) : null}
        <EmptyState.Actions>
          <div className="flex flex-col items-center gap-3 pt-3">
            {children}
          </div>
        </EmptyState.Actions>
      </EmptyState>
    </main>
  );
}
