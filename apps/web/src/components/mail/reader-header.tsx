import type { ReactNode } from "react";
import { ListToggleButton } from "@/components/mail/list-toggle-button";

export function ReaderHeader({
  start,
  actions,
}: {
  readonly start?: ReactNode;
  readonly actions?: ReactNode;
}) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-border border-b px-3">
      <div className="flex min-w-0 items-center gap-0.5">{start}</div>
      <div className="flex shrink-0 items-center gap-1.5">
        {actions}
        {actions ? <span className="mx-0.5 h-4 w-px bg-border" /> : null}
        <ListToggleButton emphasised={Boolean(actions)} />
      </div>
    </header>
  );
}
