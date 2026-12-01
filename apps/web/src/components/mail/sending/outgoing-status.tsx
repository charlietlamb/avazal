import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { clock12, weekdayClock } from "@avazal/ui/lib/time/time-label";
import { ClockIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { RetryCountdown } from "@/components/mail/sending/retry-countdown";
import { browserTimeZone } from "@/lib/browser-time-zone";
import type { TrackedSend } from "@/mail/sending/send-phase";
import type { OutgoingActions } from "@/mail/sending/use-outgoing-actions";

const STATUS = "shrink-0 text-xs leading-4";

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
          <span className={`${STATUS} text-ink-faint`}>Sending</span>
          <button
            className={`${STATUS} ml-0.5 cursor-pointer rounded-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/40`}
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
        <span className={`${STATUS} text-ink-faint`}>
          <RetryCountdown retryAt={phase.retryAt} />
        </span>
      );
    case "Scheduled":
      return (
        <span
          className={`${STATUS} flex items-center gap-1.5 self-center font-medium text-ink-muted`}
        >
          <ClockIcon aria-hidden className="size-3" />
          Sends {weekdayClock(send.sendAt, browserTimeZone())}
        </span>
      );
    case "Failed":
      return (
        <span
          className={`${STATUS} flex items-center gap-1.5 self-center font-medium text-destructive`}
        >
          <WarningCircleIcon aria-hidden className="size-3" weight="fill" />
          Not sent
        </span>
      );
    case "Sent":
      return (
        <time
          className={`${STATUS} text-ink-faint`}
          dateTime={message.sentAt.toISOString()}
        >
          {clock12(message.sentAt)}
        </time>
      );
    default:
      return <span className={`${STATUS} text-ink-faint`}>Sending</span>;
  }
}
