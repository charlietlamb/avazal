import { useNewMessageOpen } from "@/chat/channels/new-message-dialog";
import { NewMessageForm } from "@/components/chat/new-message/new-message-form";

export function NewMessageDialog() {
  return useNewMessageOpen() ? <NewMessageForm /> : null;
}
