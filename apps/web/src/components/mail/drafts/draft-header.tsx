import type { ReactNode } from "react";

export function DraftHeader({
  children,
  lead,
  summary,
}: {
  readonly children: ReactNode;
  readonly lead: ReactNode;
  readonly summary: string;
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 pt-1 pr-3 pl-2">
      {lead}
      <p className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
        {summary}
      </p>
      {children}
    </div>
  );
}
