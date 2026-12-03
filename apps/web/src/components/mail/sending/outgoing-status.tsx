import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { clock12, weekdayClock } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { ClockIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { RetryCountdown } from "@/components/mail/sending/retry-countdown";
import { browserTimeZone } from "@/lib/browser-time-zone";
import type { TrackedSend } from "@/mail/sending/send-phase";
import type { OutgoingActions } from "@/mail/sending/use-outgoing-actions";

const STAMP = "shrink-0 text-ink-faint text-xs leading-4";
const FLAG =
  "flex shrink-0 items-center gap-1.5 self-center font-medium text-xs leading-4";

export function OutgoingStatus({
  actions,
  message,
  send,
}: {
  readonly actions: OutgoingActions;
  readonly message: ThreadMessage;
  readonly send: TrackedSend;
}) {
  const { phase } = send;
  switch (phase._tag) {
    case "Undoable":
      return (
        <>
          <span className={STAMP}>Sending</span>
          <button
            className={`ml-0.5 shrink-0 cursor-pointer rounded-sm font-semibold text-ink text-xs leading-4 outline-none ${FOCUS_RING}`}
            disabled={actions.busy}
            onClick={actions.undo}
            type="button"
          >
            Undo
          </button>
        </>
      );
    case "Retrying":
      return (
        <span className={STAMP}>
          <RetryCountdown retryAt={phase.retryAt} />
        </span>
      );
    case "Scheduled":
      return (
        <span className={cn(FLAG, "text-ink-muted")}>
          <ClockIcon aria-hidden className="size-3" />
          Sends {weekdayClock(send.sendAt, browserTimeZone())}
        </span>
      );
    case "Failed":
      return (
        <span className={cn(FLAG, "text-destructive")}>
          <WarningCircleIcon aria-hidden className="size-3" weight="fill" />
          Not sent
        </span>
      );
    case "Sent":
      return (
        <time className={STAMP} dateTime={message.sentAt.toISOString()}>
          {clock12(message.sentAt)}
        </time>
      );
    default:
      return <span className={STAMP}>Sending</span>;
  }
}
