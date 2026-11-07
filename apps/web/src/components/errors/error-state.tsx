import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

export function ErrorState({
  actions,
  description,
  detail,
  title,
}: {
  readonly actions: ReactNode;
  readonly description: string | null;
  readonly detail?: string | null;
  readonly title: string;
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-5 bg-background px-6 pb-12 text-center">
      <EmptyState variant="pane">
        <EmptyState.Title key={title} render={(props) => <h1 {...props} />}>
          {title}
        </EmptyState.Title>
        {description ? (
          <EmptyState.Description>{description}</EmptyState.Description>
        ) : null}
      </EmptyState>
      <div className="flex items-center gap-2">{actions}</div>
      {detail ? (
        <p className="max-w-md break-words font-mono text-2xs text-ink-ghost leading-4">
          {detail}
        </p>
      ) : null}
    </main>
  );
}
