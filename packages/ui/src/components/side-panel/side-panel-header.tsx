import type { ReactNode } from "react";

export function SidePanelHeader({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-border border-b pr-3 pl-5">
      {children}
    </header>
  );
}
