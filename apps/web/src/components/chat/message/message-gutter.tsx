import { gutterClock } from "@/chat/chat-time";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageGutter() {
  const { message } = useMessage().state;
  return (
    <span className="flex h-5.5 w-9 shrink-0 items-center justify-end">
      <time
        className="invisible w-max text-3xs text-ink-subtle tabular-nums leading-3 group-focus-within/message:visible group-hover/message:visible"
        dateTime={message.sentAt.toISOString()}
      >
        {gutterClock(message.sentAt)}
      </time>
    </span>
  );
}
