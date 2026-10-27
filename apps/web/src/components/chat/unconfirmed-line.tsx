import type { OutboxEntry } from "@/chat/composer/outbox";
import { useCheckBeforeResend } from "@/chat/composer/use-check-before-resend";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { OutboxLine } from "@/components/chat/outbox-line";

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
      <OutboxLine
        actions={[
          {
            busy: resend.checking,
            label: "Retry",
            onClick: resend.check,
            primary: true,
          },
          { label: "Dismiss", onClick: onDismiss },
        ]}
        text="May have sent. Check before retrying."
        tone="unsure"
      />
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
