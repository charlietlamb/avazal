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
      <div className="flex max-w-sm flex-col items-center gap-1.5">
        <h1 className="text-balance font-medium text-[15px] text-ink leading-5">
          {title}
        </h1>
        {description ? (
          <p className="whitespace-pre-line text-pretty text-[13px] text-ink-faint leading-[18px]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">{actions}</div>
      {detail ? (
        <p className="max-w-md break-words font-mono text-[11px] text-ink-ghost leading-4">
          {detail}
        </p>
      ) : null}
    </main>
  );
}
