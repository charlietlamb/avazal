import { createContext, use } from "react";
import type { LinkTarget } from "@/chat/connect/provider-links";
import { ChatSourceMark } from "@/components/chat/sources/chat-source-mark";

export interface HeaderSource {
  readonly name: string | null;
  readonly to: LinkTarget;
}

export const ConversationSourceContext = createContext<HeaderSource | null>(
  null
);

export function ConversationSource() {
  const source = use(ConversationSourceContext);
  if (source === null) {
    return null;
  }
  return (
    <ChatSourceMark
      className="layout-end size-6 rounded-sm [&_svg]:size-3"
      name={source.name}
      to={source.to}
    />
  );
}
