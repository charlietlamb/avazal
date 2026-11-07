import type { Conversation } from "@avazal/schema/chat/chat";
import { conversationTitle } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationBar } from "@/components/chat/conversation-bar";

export function UntitledHeader({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { members } = useChatDirectory();
  const title = conversationTitle(conversation, members);
  return (
    <ConversationBar source={{ name: title, to: conversation.id }}>
      <ConversationBar.Title>
        <ConversationBar.Name>{title}</ConversationBar.Name>
      </ConversationBar.Title>
      <ConversationBar.Bell conversationId={conversation.id} />
      <ConversationBar.More />
    </ConversationBar>
  );
}
