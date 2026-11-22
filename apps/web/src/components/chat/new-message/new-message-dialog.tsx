import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useNewMessageOpen } from "@/chat/channels/new-message-dialog";
import { NewMessageForm } from "@/components/chat/new-message/new-message-form";

export function NewMessageDialog() {
  return (
    <DialogPresence value={useNewMessageOpen()}>
      {() => <NewMessageForm />}
    </DialogPresence>
  );
}
