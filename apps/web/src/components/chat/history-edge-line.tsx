import type { ReactNode } from "react";

export function HistoryEdgeLine({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <output
      aria-live="polite"
      className="flex h-11 items-center gap-3 px-6 text-xs"
    >
      <span className="h-px flex-1 bg-border-subtle" />
      {children}
      <span className="h-px flex-1 bg-border-subtle" />
    </output>
  );
}
