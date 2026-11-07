import { useMessage } from "@/components/chat/message/message-context";
import { BroadcastLine } from "@/components/chat/stream/lines/broadcast-line";

export function MessageBroadcast() {
  const { message } = useMessage().state;
  return message.thread?.broadcast ? <BroadcastLine message={message} /> : null;
}
