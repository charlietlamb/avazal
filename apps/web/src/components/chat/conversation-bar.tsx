import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/provider-links";
import { ChatSourceMark } from "@/components/chat/chat-source-mark";
import { HeaderActions } from "@/components/chat/header-actions";
import { CONVERSATION_ICON_BUTTON } from "@/components/chat/header-styles";

export interface HeaderSource {
  readonly name: string | null;
  readonly to: LinkTarget;
}

export function ConversationBar({
  bell = true,
  children,
  end,
  more,
  muted = false,
  source,
}: {
  readonly bell?: boolean;
  readonly children: ReactNode;
  readonly end?: ReactNode;
  readonly more?: ReactNode;
  readonly muted?: boolean;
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
      {end}
      <HeaderActions
        bell={bell}
        button={CONVERSATION_ICON_BUTTON}
        label="More"
        more={more}
        muted={muted}
      />
    </header>
  );
}
