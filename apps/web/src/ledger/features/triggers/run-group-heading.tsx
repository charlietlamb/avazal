import type { ReactNode } from "react";

export function RunGroupHeading({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-3 px-2 font-medium text-ink-muted text-xs/4">
      {children}
    </div>
  );
}
