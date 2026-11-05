import { useNewMessageOpen } from "@/chat/new-message-dialog";
import { NewMessageForm } from "@/components/chat/new-message/new-message-form";

export function NewMessageDialog() {
  return useNewMessageOpen() ? <NewMessageForm /> : null;
}
