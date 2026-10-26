import type { OutboxEntry } from "@/chat/composer/outbox";
import { notSentLine } from "@/chat/composer/send-failure";
import { AlertIcon } from "@/components/chat/composer/composer-icons";
import {
  OUTBOX_LINE,
  OUTBOX_PRIMARY_ACTION,
  OUTBOX_SECONDARY_ACTION,
} from "@/components/chat/outbox-actions";
import { ReconnectLine } from "@/components/chat/reconnect-line";
import { UnconfirmedLine } from "@/components/chat/unconfirmed-line";

export function OutboxStatusLine({
  entry,
  onDiscard,
  onRetry,
}: {
  readonly entry: OutboxEntry;
  readonly onDiscard: () => void;
  readonly onRetry: () => void;
}) {
  switch (entry.status._tag) {
    case "Sending":
      return null;
    case "Waiting":
      return (
        <p className={OUTBOX_LINE} role="status">
          <span className="text-ink-subtle">
            Waiting for a connection to send
          </span>
          <button
            className={OUTBOX_SECONDARY_ACTION}
            onClick={onDiscard}
            type="button"
          >
            Delete
          </button>
        </p>
      );
    case "Unsynced":
      return (
        <p className={OUTBOX_LINE} role="status">
          <span className="text-ink-subtle">Sent. Syncing…</span>
        </p>
      );
    case "Reconnect":
      return (
        <ReconnectLine
          entry={entry}
          onDiscard={onDiscard}
          reason={entry.status.reason}
        />
      );
    case "Unconfirmed":
      return (
        <UnconfirmedLine
          entry={entry}
          onDismiss={onDiscard}
          onResend={onRetry}
        />
      );
    default:
      return (
        <p className={OUTBOX_LINE} role="alert">
          <AlertIcon className="shrink-0 text-destructive" strokeWidth="1.4" />
          <span className="text-destructive">
            {notSentLine(entry.status.reason)}
          </span>
          <button
            className={OUTBOX_PRIMARY_ACTION}
            onClick={onRetry}
            type="button"
          >
            Retry
          </button>
          <button
            className={OUTBOX_SECONDARY_ACTION}
            onClick={onDiscard}
            type="button"
          >
            Delete
          </button>
        </p>
      );
  }
}
