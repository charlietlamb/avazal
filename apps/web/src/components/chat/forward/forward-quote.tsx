import { useForward } from "@/components/chat/composer/forward/forward-context";
import { MessageQuote } from "@/components/chat/message/message-quote";

export function ForwardQuote() {
  const { meta } = useForward();
  return (
    <MessageQuote
      className="ring-1 ring-border ring-inset"
      message={meta.message}
      withPlace
    />
  );
}
