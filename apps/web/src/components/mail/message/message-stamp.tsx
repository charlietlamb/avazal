import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { clock12 } from "@avazal/ui/lib/time/time-label";

const STAMP = "shrink-0 text-ink-faint text-xs leading-4";

export function MessageStamp({
  message,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly sending: boolean;
}) {
  if (sending) {
    return <span className={STAMP}>Sending…</span>;
  }
  return (
    <time className={STAMP} dateTime={message.sentAt.toISOString()}>
      {clock12(message.sentAt)}
    </time>
  );
}
