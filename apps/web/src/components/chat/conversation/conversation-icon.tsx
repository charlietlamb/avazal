import type { Conversation } from "@avazal/schema/chat/chat";
import type { SVGProps } from "react";
import { HashIcon, LockIcon, SharedIcon } from "@/components/chat/chat-icons";

type ConversationIconProps = SVGProps<SVGSVGElement> & {
  readonly conversation: Conversation;
};

export function ChannelKindIcon({
  conversation,
  ...props
}: ConversationIconProps) {
  return conversation.kind === "private" ? (
    <LockIcon {...props} />
  ) : (
    <HashIcon {...props} />
  );
}

export function ConversationIcon({
  conversation,
  ...props
}: ConversationIconProps) {
  if (conversation.shared !== "none") {
    return <SharedIcon {...props} />;
  }
  return <ChannelKindIcon conversation={conversation} {...props} />;
}
