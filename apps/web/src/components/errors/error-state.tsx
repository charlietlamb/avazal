import type { ReactNode } from "react";
import { PaneMessage } from "@/components/layout/pane-message";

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
      <PaneMessage description={description} heading="h1" title={title} />
      <div className="flex items-center gap-2">{actions}</div>
      {detail ? (
        <p className="max-w-md break-words font-mono text-[11px] text-ink-ghost leading-4">
          {detail}
        </p>
      ) : null}
    </main>
  );
}
