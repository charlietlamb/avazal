import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { messageTime } from "@/mail/mail-time";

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
      <span className="shrink-0 rounded-[5px] bg-brand/8 px-1.5 py-0.5 font-medium text-[11px] text-brand-text leading-3">
        Sending
      </span>
    );
  }
  return (
    <time
      className="shrink-0 text-ink-muted text-xs leading-4"
      dateTime={message.sentAt.toISOString()}
    >
      {messageTime(message.sentAt, now)}
    </time>
  );
}
