import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useConversationBarTabs } from "@/components/chat/conversation-bar/conversation-bar-tabs";
import {
  ConversationSourceContext,
  type HeaderSource,
} from "@/components/chat/conversation-bar/conversation-source";
import { usePaneBar } from "@/panes/frame/pane-header";

export function ConversationBarRoot({
  children,
  source,
}: {
  readonly children: ReactNode;
  readonly source: HeaderSource;
}) {
  /* In a split pane this bar is the pane's header: one title row, not two. */
  const bar = usePaneBar({ compact: true });
  const tabs = useConversationBarTabs();
  if (bar.id === null) {
    return (
      <header className="@container/conversation-bar flex h-11 shrink-0 items-center gap-2 pr-3 pl-4">
        <ConversationSourceContext value={source}>
          {children}
        </ConversationSourceContext>
      </header>
    );
  }
  return (
    <header
      className={cn(
        "@container/conversation-bar flex shrink-0 items-center",
        bar.className
      )}
      data-pane-drag={bar.id}
    >
      {bar.lead}
      {children}
      <span
        className="layout-end flex shrink-0 items-center gap-1 empty:hidden [&_[data-status-label]]:sr-only"
        ref={tabs?.actions}
      />
      {bar.trail}
    </header>
  );
}
