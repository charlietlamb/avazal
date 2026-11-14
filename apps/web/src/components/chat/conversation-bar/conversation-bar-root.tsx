import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/connect/provider-links";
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
  return (
    <header
      className={cn(
        "@container/conversation-bar flex h-10 shrink-0 items-center gap-1.5 pr-2.5 pl-4",
        pane !== null && PANE_BAR
      )}
      data-pane-drag={pane ?? undefined}
    >
      {pane === null ? null : <PaneNav />}
      <ChatSourceMark
        className="mr-0.5 size-6 rounded-sm [&_svg]:size-3"
        name={source.name}
        to={source.to}
      />
      {children}
      {pane === null ? null : <PaneControls id={pane} />}
    </header>
  );
}
