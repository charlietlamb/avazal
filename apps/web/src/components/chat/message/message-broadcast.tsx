import { BroadcastLine } from "@/components/chat/broadcast-line";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageBroadcast() {
  const { message } = useMessage().state;
  return message.thread?.broadcast ? <BroadcastLine message={message} /> : null;
}
