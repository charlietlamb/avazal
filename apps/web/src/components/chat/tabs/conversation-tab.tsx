import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type ConversationPanel, panelSearch } from "@/chat/chat-view";
import { TabCount } from "@/components/chat/tab-count";

export function ConversationTab({
  active,
  children,
  count = null,
  icon,
  panel,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly count?: number | null;
  readonly icon?: ReactNode;
  readonly panel: ConversationPanel;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 max-w-50 shrink-0 items-center gap-1.5 font-medium text-label leading-4 outline-none focus-visible:text-ink [&_svg]:size-3.5 [&_svg]:shrink-0",
        active
          ? "text-ink shadow-underline"
          : "text-ink-muted hover:text-ink-secondary"
      )}
      search={panelSearch(panel)}
      to="."
    >
      {icon}
      <span className="truncate">{children}</span>
      {count === null ? null : <TabCount>{count}</TabCount>}
    </Link>
  );
}
