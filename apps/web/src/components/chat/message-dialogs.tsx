import { DeleteMessageDialog } from "@/components/chat/delete-message-dialog";
import {
  ForwardMessageDialog,
  noteContent,
} from "@/components/chat/forward-message-dialog";
import {
  useMessageActions,
  useMessageUi,
} from "@/components/chat/message-actions-context";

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
        onForward={(message, target, note) =>
          actions.forward(message, target, noteContent(note))
        }
      />
    </>
  );
}
