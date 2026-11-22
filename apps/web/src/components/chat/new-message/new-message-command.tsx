import { openNewMessage } from "@/chat/channels/new-message-dialog";
import { NewMessageDialog } from "@/components/chat/new-message/new-message-dialog";
import { useShortcutCommand } from "@/keyboard/use-command-keys";

export function NewMessageCommand() {
  useShortcutCommand("chat.newMessage", openNewMessage);
  return <NewMessageDialog />;
}
