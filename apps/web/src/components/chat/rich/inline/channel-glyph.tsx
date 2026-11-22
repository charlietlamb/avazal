import type { Conversation } from "@avazal/schema/chat/chat";
import { LockIcon } from "@/components/chat/chat-icons";
import { ConversationMark } from "@/components/chat/conversation/conversation-mark";

export function ChannelGlyph({
  conversation,
}: {
  readonly conversation: Conversation | undefined;
}) {
  if (conversation === undefined) {
    return "#";
  }
  if (conversation.shared !== "none") {
    return <ConversationMark conversation={conversation} />;
  }
  return conversation.kind === "private" ? <LockIcon /> : "#";
}
