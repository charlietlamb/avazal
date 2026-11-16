import type { RunSource } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  conversationPlace,
  conversationWithId,
  speakerOf,
} from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useMessageSource() {
  const { conversations, members } = useChatDirectory();
  return (message: ChatMessage): RunSource => {
    const place = conversationPlace(
      conversationWithId(conversations, message.conversationId),
      members
    );
    const author = speakerOf(message.author, members).name;
    return {
      _tag: "ChatThread",
      conversationId: message.conversationId,
      threadRootId: message.thread?.rootId ?? message.id,
      messageId: message.id,
      label: `${place} · ${author}'s thread`,
    };
  };
}
