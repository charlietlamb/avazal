import { EditedMark } from "@/components/chat/message/edited-mark";
import { editedInHeader } from "@/components/chat/message/layout/message-payload";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageEdited() {
  const { message } = useMessage().state;
  if (!editedInHeader(message) || message.editedAt === null) {
    return null;
  }
  return <EditedMark at={message.editedAt} />;
}
