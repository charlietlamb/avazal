import type { Conversation } from "@avazal/schema/chat/chat";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import type { ConversationContent } from "@/components/chat/conversation/conversation-screen";
import { showChatOffer } from "@/components/chat/feedback/chat-toasts";

const TOAST_ID = "linked-message-unavailable";

export function useUnavailableMessageToast(
  conversation: Conversation,
  content: ConversationContent
) {
  const search = useSearch({ strict: false });
  const navigate = useChatNavigate();
  const messageId = search.message ? (search.thread ?? search.message) : null;
  const unavailable =
    messageId !== null &&
    !content.loading &&
    !content.messages.some((message) => message.id === messageId);
  const conversationId = conversation.id;
  useEffect(() => {
    if (!unavailable) {
      return;
    }
    showChatOffer(TOAST_ID, "This message is unavailable", "", {
      label: "Back to latest",
      act: () => navigate(conversationSearch(conversationId)),
    });
    return () => panelToasts.dismiss(TOAST_ID);
  }, [unavailable, messageId, conversationId]);
}
