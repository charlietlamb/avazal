import type { ReactNode } from "react";

const EDGE_LINE = "flex h-11 items-center gap-3 px-4 text-xs";

function EdgeRule() {
  return <span className="h-px flex-1 bg-border-subtle" />;
}

export function HistoryEdgeLine({
  as: Root = "output",
  children,
}: {
  readonly as?: "div" | "output";
  readonly children: ReactNode;
}) {
  return (
    <Root
      aria-live={Root === "output" ? "polite" : undefined}
      className={EDGE_LINE}
    >
      <EdgeRule />
      {children}
      <EdgeRule />
    </Root>
  );
}
