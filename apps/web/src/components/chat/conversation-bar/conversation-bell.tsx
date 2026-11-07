import type { ConversationId } from "@avazal/schema/chat/ids";
import { useConversationMuted } from "@/chat/use-conversation-muted";
import { CONVERSATION_BAR_BUTTON } from "@/components/chat/conversation-bar/conversation-bar-button";
import { HeaderBell } from "@/components/chat/header-bell";

export function ConversationBell({
  conversationId,
}: {
  readonly conversationId: ConversationId;
}) {
  return (
    <HeaderBell
      className={CONVERSATION_BAR_BUTTON}
      muted={useConversationMuted(conversationId)}
    />
  );
}
