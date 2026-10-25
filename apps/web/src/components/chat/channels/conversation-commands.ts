import type { Conversation } from "@avazal/schema/chat";
import { conversationUrl } from "@/chat/channel-admin";
import { showChatNotice } from "@/chat/chat-toasts";
import { type DetailsTab, patchChatSearch } from "@/chat/chat-view";

const copy = async (id: string, title: string, text: string) => {
  await navigator.clipboard.writeText(text);
  showChatNotice(id, title);
};

export const copyConversationLink = (conversation: Conversation) =>
  copy(
    `chat-conversation-link:${conversation.id}`,
    "Link copied",
    conversationUrl(window.location, conversation)
  ).catch(() => undefined);

export const copyConversationName = (conversation: Conversation) =>
  copy(
    `chat-conversation-name:${conversation.id}`,
    "Name copied",
    `#${conversation.name ?? ""}`
  ).catch(() => undefined);

export const copyConversationId = (conversation: Conversation) =>
  copy(
    `chat-conversation-id:${conversation.id}`,
    "Channel ID copied",
    conversation.externalId
  ).catch(() => undefined);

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
