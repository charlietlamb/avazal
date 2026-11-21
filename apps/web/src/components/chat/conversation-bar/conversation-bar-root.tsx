import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/connect/provider-links";
import { useConversationBarTabs } from "@/components/chat/conversation-bar/conversation-bar-tabs";
import { ChatSourceMark } from "@/components/chat/sources/chat-source-mark";
import { usePaneBar } from "@/panes/frame/pane-header";

export interface HeaderSource {
  readonly name: string | null;
  readonly to: LinkTarget;
}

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
        <ChatSourceMark
          className="mr-0.5 size-6 rounded-sm [&_svg]:size-3"
          name={source.name}
          to={source.to}
        />
        {children}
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
