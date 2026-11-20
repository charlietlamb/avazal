import { ForwardMessageDialog } from "@/components/chat/forward/forward-message-dialog";
import { DeleteMessageDialog } from "@/components/chat/message/delete-message-dialog";
import {
  useMessageActions,
  useMessageUi,
} from "@/components/chat/message/message-actions-context";
import { SendToAgentDialog } from "@/components/chat/message/send-to-agent-dialog";
import { MessageItemDialog } from "@/components/tasks/new-item/message-item-dialog";

export function MessageDialogs() {
  const value = useMessageActions();
  const active = useMessageUi(value?.store, (ui) => ui.active, null);
  if (value === null) {
    return null;
  }
  const { actions, store } = value;
  const close = () => store.set({ active: null });
  return (
    <>
      <DeleteMessageDialog
        message={active?.overlay === "delete" ? active.message : null}
        onClose={close}
        onDelete={actions.remove}
      />
      <ForwardMessageDialog
        message={active?.overlay === "forward" ? active.message : null}
        onClose={close}
        onForward={actions.forward}
      />
      <SendToAgentDialog
        message={active?.overlay === "agent" ? active.message : null}
        onClose={close}
      />
      <MessageItemDialog
        message={active?.overlay === "item" ? active.message : null}
        onClose={close}
      />
    </>
  );
}
