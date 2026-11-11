import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/connect/provider-links";
import { ChatSourceMark } from "@/components/chat/sources/chat-source-mark";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { PaneControls, PaneNav } from "@/panes/frame/pane-header";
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
        "@container/conversation-bar flex h-11 shrink-0 items-center gap-2 pr-3 pl-4.5",
        pane !== null &&
          "cursor-grab select-none gap-1.5 pr-1.5 pl-2 active:cursor-grabbing"
      )}
      data-pane-drag={pane ?? undefined}
    >
      {pane === null ? null : <PaneNav />}
      <ChatSourceMark
        className="mr-0.5 size-7 rounded-control [&_svg]:size-3.5"
        name={source.name}
        to={source.to}
      />
      {children}
      {pane === null ? null : <PaneControls icon={<PaneGlyph />} id={pane} />}
    </header>
  );
}
