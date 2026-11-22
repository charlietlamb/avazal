import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useNavigate } from "@tanstack/react-router";
import { useMessageContext } from "@/agents/use-message-context";
import { NewRunDialog } from "@/components/agents/new-run/new-run-dialog";

export function SendToAgentDialog({
  message,
  onClose,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
}) {
  const contextOf = useMessageContext();
  const navigate = useNavigate();
  return (
    <DialogPresence value={message}>
      {(shown) => (
        <NewRunDialog
          context={contextOf(shown)}
          onClose={onClose}
          onStarted={(run) => {
            onClose();
            navigate({ to: "/agents", search: { run: run.id } }).catch(
              () => undefined
            );
          }}
        />
      )}
    </DialogPresence>
  );
}
