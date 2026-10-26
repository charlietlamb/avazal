import type { OutboxEntry } from "@/chat/composer/outbox";
import { useCheckBeforeResend } from "@/chat/composer/use-check-before-resend";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { AlertIcon } from "@/components/chat/composer/composer-icons";
import {
  OUTBOX_LINE,
  OUTBOX_PRIMARY_ACTION,
  OUTBOX_SECONDARY_ACTION,
} from "@/components/chat/outbox-actions";

export function UnconfirmedLine({
  entry,
  onDismiss,
  onResend,
}: {
  readonly entry: OutboxEntry;
  readonly onDismiss: () => void;
  readonly onResend: () => void;
}) {
  const resend = useCheckBeforeResend(entry);
  return (
    <>
      <p className={OUTBOX_LINE} role="status">
        <AlertIcon className="shrink-0 text-warning" strokeWidth="1.4" />
        <span className="text-ink-muted">
          May have sent. Check before retrying.
        </span>
        <button
          aria-busy={resend.checking}
          className={OUTBOX_PRIMARY_ACTION}
          disabled={resend.checking}
          onClick={resend.check}
          type="button"
        >
          Retry
        </button>
        <button
          className={OUTBOX_SECONDARY_ACTION}
          onClick={onDismiss}
          type="button"
        >
          Dismiss
        </button>
      </p>
      {resend.confirming ? (
        <ChannelConfirmDialog
          confirmLabel="Send again"
          description="It isn't in the conversation yet, but it may still arrive. Sending again could post it twice."
          destructive={false}
          onClose={resend.cancel}
          onConfirm={() => Promise.resolve(onResend())}
          title="Send this message again?"
        />
      ) : null}
    </>
  );
}
