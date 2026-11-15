import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/connect/provider-links";
import { useConversationBarTabs } from "@/components/chat/conversation-bar/conversation-bar-tabs";
import { ChatSourceMark } from "@/components/chat/sources/chat-source-mark";
import { PANE_BAR, PaneControls, PaneNav } from "@/panes/frame/pane-header";
import { usePaneHeaderClaim } from "@/panes/pane-context";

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
  const pane = usePaneHeaderClaim();
  const tabs = useConversationBarTabs();
  if (pane === null) {
    return (
      <header className="@container/conversation-bar flex h-10 shrink-0 items-center gap-1.5 pr-2.5 pl-4">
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
        PANE_BAR,
        "h-8 gap-1 pr-1.5 pl-1.5 shadow-[inset_0_-1px_0_var(--color-border)]"
      )}
      data-pane-drag={pane}
    >
      <PaneNav />
      {children}
      <span
        className="flex shrink-0 items-center gap-1 empty:hidden [&_[data-status-label]]:sr-only"
        ref={tabs?.actions}
      />
      <PaneControls id={pane} />
    </header>
  );
}
