import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { useNavigate } from "@tanstack/react-router";
import { useMessageSource } from "@/agents/use-message-source";
import { NewRunDialog } from "@/components/agents/new-run/new-run-dialog";

export function SendToAgentDialog({
  message,
  onClose,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
}) {
  const sourceOf = useMessageSource();
  const navigate = useNavigate();
  if (message === null) {
    return null;
  }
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
      source={sourceOf(message)}
    />
  );
}
