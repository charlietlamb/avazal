import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { usePaneBar } from "@/panes/frame/pane-header";
import { DOCUMENT_BAR } from "@/viewables/document-crumb";

/* Paper H1 · A: the one bar over every viewable, title left and every action right. */
export function ViewableBar({
  actions,
  children,
}: {
  readonly actions: ReactNode;
  readonly children: ReactNode;
}) {
  const bar = usePaneBar();
  return (
    <header
      className={cn(
        "@container/viewable flex shrink-0 items-center gap-2 border-border border-b",
        bar.id === null ? DOCUMENT_BAR : "h-11 pr-2.5 pl-3",
        bar.className
      )}
      data-pane-drag={bar.id ?? undefined}
    >
      {bar.lead}
      {children}
      <span className="ml-auto flex shrink-0 items-center gap-0.5">
        {actions}
      </span>
      {bar.trail}
    </header>
  );
}
