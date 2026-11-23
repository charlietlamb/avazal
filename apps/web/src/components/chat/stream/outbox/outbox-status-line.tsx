import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { notSentLine } from "@/chat/composer/sending/send-failure";
import { ReconnectLine } from "@/components/chat/stream/lines/reconnect-line";
import { UnconfirmedLine } from "@/components/chat/stream/lines/unconfirmed-line";
import { OutboxLine } from "@/components/chat/stream/outbox/outbox-line";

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
    case "Delivered":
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
      return <UnconfirmedLine entry={entry} />;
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
