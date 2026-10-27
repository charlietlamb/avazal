import { NewMessageForm } from "@/components/chat/new-message/new-message-form";
import { useNewMessageOpen } from "@/components/chat/new-message/new-message-store";

export function NewMessageDialog() {
  return useNewMessageOpen() ? <NewMessageForm /> : null;
}
