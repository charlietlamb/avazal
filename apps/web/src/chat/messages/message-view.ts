import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatView } from "@/chat/view/chat-view";

interface Threaded {
  readonly id: ExternalId;
  readonly thread: { readonly rootId: ExternalId } | null;
}

const replyRoot = (message: Threaded | null | undefined) =>
  message?.thread != null && message.thread.rootId !== message.id
    ? message.thread.rootId
    : null;

export const isThreadReply = (message: Threaded) => replyRoot(message) !== null;

export const messageView = (
  conversationId: ConversationId,
  message: Threaded | null | undefined
): Extract<ChatView, { kind: "conversation" }> => ({
  kind: "conversation",
  conversationId,
  threadId: replyRoot(message),
});

export const messageAt = (
  conversationId: ConversationId,
  message: Threaded
): Extract<ChatView, { kind: "conversation" }> => ({
  ...messageView(conversationId, message),
  messageId: message.id,
});
