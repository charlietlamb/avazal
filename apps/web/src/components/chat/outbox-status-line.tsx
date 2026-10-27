import type { OutboxEntry } from "@/chat/composer/outbox";
import { notSentLine } from "@/chat/composer/send-failure";
import { OutboxLine } from "@/components/chat/outbox-line";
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
  const remove = { label: "Delete", onClick: onDiscard };
  switch (entry.status._tag) {
    case "Sending":
      return null;
    case "Waiting":
      return (
        <OutboxLine
          actions={[remove]}
          text="Waiting for connection"
          tone="waiting"
        />
      );
    case "Unsynced":
      return <OutboxLine text="Sent. Syncing…" tone="syncing" />;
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
        <OutboxLine
          actions={[
            { label: "Retry", onClick: onRetry, primary: true },
            remove,
          ]}
          text={notSentLine(entry.status.reason)}
          tone="failed"
        />
      );
  }
}
