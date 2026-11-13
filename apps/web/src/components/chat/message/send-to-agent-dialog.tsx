import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { useNavigate } from "@tanstack/react-router";
import {
  conversationTitle,
  conversationWithId,
  isChannel,
  speakerOf,
} from "@/chat/directory/chat-directory";
import { NewRunDialog } from "@/components/agents/new-run/new-run-dialog";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SendToAgentDialog({
  message,
  onClose,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
}) {
  const { conversations, members } = useChatDirectory();
  const navigate = useNavigate();
  const conversation =
    message === null
      ? undefined
      : conversationWithId(conversations, message.conversationId);
  if (message === null) {
    return null;
  }
  const place = conversation
    ? conversationTitle(conversation, members)
    : "Chat";
  const author = speakerOf(message.author, members).name;
  return (
    <NewRunDialog
      onClose={onClose}
      onStarted={(run) => {
        onClose();
        navigate({ to: "/agents", search: { run: run.id } }).catch(
          () => undefined
        );
      }}
      open
      prompt={plainText(message.content)}
      source={{
        _tag: "ChatThread",
        conversationId: message.conversationId,
        threadRootId: message.thread?.rootId ?? message.id,
        messageId: message.id,
        label: `${isChannel(conversation) ? "# " : ""}${place} · ${author}'s thread`,
      }}
    />
  );
}
