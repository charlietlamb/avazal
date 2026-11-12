import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { expandedTime } from "@/mail/mail-time";

export function MessageStamp({
  message,
  now,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly sending: boolean;
}) {
  if (sending) {
    return (
      <span className="shrink-0 rounded-sm bg-brand/8 px-1.5 py-0.5 font-medium text-2xs text-brand-text leading-3">
        Sending
      </span>
    );
  }
  return (
    <time
      className="min-w-0 truncate text-ink-faint text-xs leading-4"
      dateTime={message.sentAt.toISOString()}
    >
      {expandedTime(message.sentAt, now)}
    </time>
  );
}
