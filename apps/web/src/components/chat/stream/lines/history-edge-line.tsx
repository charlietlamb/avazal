import type { ReactNode } from "react";

export const EDGE_LINE = "flex h-11 items-center gap-3 px-6 text-xs";

export function EdgeRule() {
  return <span className="h-px flex-1 bg-border-subtle" />;
}

export function HistoryEdgeLine({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <output aria-live="polite" className={EDGE_LINE}>
      <EdgeRule />
      {children}
      <EdgeRule />
    </output>
  );
}
