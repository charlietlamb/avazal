import type { Conversation } from "@avazal/schema/chat/chat";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { ConversationBar } from "@/components/chat/conversation-bar/conversation-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
      <ConversationBar.Source />
      <ConversationBar.More />
    </ConversationBar>
  );
}
