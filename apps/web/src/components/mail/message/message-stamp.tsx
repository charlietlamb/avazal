import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { clock12 } from "@avazal/ui/lib/time/time-label";

export function MessageStamp({
  message,
}: {
  readonly message: ThreadMessage;
}) {
  return (
    <time
      className="shrink-0 text-ink-faint text-xs leading-4"
      dateTime={message.sentAt.toISOString()}
    >
      {clock12(message.sentAt)}
    </time>
  );
}
