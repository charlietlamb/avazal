import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/connect/provider-links";
import { ChatSourceMark } from "@/components/chat/sources/chat-source-mark";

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
  return (
    <header className="@container/conversation-bar flex h-11 shrink-0 items-center gap-2 pr-3 pl-4.5">
      <ChatSourceMark
        className="mr-0.5 size-7 rounded-control [&_svg]:size-3.5"
        name={source.name}
        to={source.to}
      />
      {children}
    </header>
  );
}
