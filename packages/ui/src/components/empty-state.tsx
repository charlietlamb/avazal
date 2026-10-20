import type { ReactNode } from "react";

export function EmptyState({
  action,
  description,
  title,
}: {
  readonly action?: ReactNode;
  readonly description?: ReactNode;
  readonly title: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-border border-dashed px-6 py-10 text-center">
      <div className="flex flex-col items-center gap-1">
        <p className="font-medium text-[13px] text-ink leading-5">{title}</p>
        {description ? (
          <p className="max-w-xs text-pretty text-ink-muted text-xs leading-4">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
