import { clock } from "@avazal/ui/lib/time/time-label";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageGutter() {
  const { message } = useMessage().state;
  return (
    <span className="flex h-5 w-8 shrink-0 items-center justify-end">
      <time
        className="invisible w-max text-3xs text-ink-muted tabular-nums leading-3 group-focus-within/message:visible group-hover/message:visible"
        dateTime={message.sentAt.toISOString()}
      >
        {clock(message.sentAt)}
      </time>
    </span>
  );
}
