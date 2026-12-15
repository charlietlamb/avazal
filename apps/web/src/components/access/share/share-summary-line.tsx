import type { ReactNode } from "react";

export function ShareSummaryLine({
  actions,
  lead,
  children,
}: {
  readonly actions?: ReactNode;
  readonly lead: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2.5">
      {lead}
      <span className="min-w-0 flex-1 truncate text-ink-body text-label leading-4.5">
        {children}
      </span>
      {actions}
    </div>
  );
}
