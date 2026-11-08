import type { Conversation } from "@avazal/schema/chat/chat";
import { conversationUrl } from "@/chat/channels/channel-admin";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { DetailsTab } from "@/chat/view/chat-view";
import { copyWithNotice } from "@/components/chat/feedback/chat-toasts";

export const copyConversationLink = (conversation: Conversation) =>
  copyWithNotice(
    `chat-conversation-link:${conversation.id}`,
    "Link copied",
    conversationUrl(window.location, conversation)
  );

export const copyConversationName = (conversation: Conversation) =>
  copyWithNotice(
    `chat-conversation-name:${conversation.id}`,
    "Name copied",
    `#${conversation.name ?? ""}`
  );

export const copyConversationId = (conversation: Conversation) =>
  copyWithNotice(
    `chat-conversation-id:${conversation.id}`,
    "Channel ID copied",
    conversation.externalId
  );

export const detailsOf =
  (conversation: Conversation, tab: DetailsTab) =>
  <Search extends object>(prev: Search) => ({
    ...patchChatSearch({
      kind: "conversation",
      conversationId: conversation.id,
      threadId: null,
    })(prev),
    details: tab,
  });
