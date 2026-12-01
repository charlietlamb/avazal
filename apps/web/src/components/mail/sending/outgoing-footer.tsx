import { Button } from "@avazal/ui/components/buttons/button";
import { QuietButton } from "@/components/mail/list/quiet-button";
import type { TrackedSend } from "@/mail/sending/send-phase";
import type { OutgoingActions } from "@/mail/sending/use-outgoing-actions";
import { useMailActions } from "@/mail/threads/mail-actions";

const NOT_SENT_REASON = "Gmail didn't accept this message.";
const ROW = "flex items-center gap-2 pt-2";


export function OutgoingFooter({
  actions,
  send,
}: {
  readonly actions: OutgoingActions;
  readonly send: TrackedSend;
}) {
  const { connect } = useMailActions();
  const { phase } = send;
  if (phase._tag === "Scheduled") {
    return (
      <div className={ROW}>
        <QuietButton
          disabled={actions.busy}
          onClick={actions.sendNow}
          size="compact-sm"
        >
          Send now
        </QuietButton>
        <Button
          disabled={actions.busy}
          onClick={actions.edit}
          size="compact-sm"
          variant="quiet"
        >
          Edit
        </Button>
        <Button
          disabled={actions.busy}
          onClick={actions.cancel}
          size="compact-sm"
          variant="quiet"
        >
          Cancel
        </Button>
      </div>
    );
  }
  if (phase._tag !== "Failed") {
    return null;
  }
  return (
    <>
      <p className="pt-2 text-ink-muted text-label leading-4.5">
        {phase.reason ?? NOT_SENT_REASON}
      </p>
      <div className={ROW}>
        {phase.reconnect ? (
          <Button
            className="rounded-control"
            onClick={connect}
            size="mail"
            variant="default"
          >
            Reconnect
          </Button>
        ) : null}
        <QuietButton disabled={actions.busy} onClick={actions.retry}>
          Retry
        </QuietButton>
        <Button
          disabled={actions.busy}
          onClick={actions.edit}
          size="mail"
          variant="quiet"
        >
          Edit
        </Button>
      </div>
    </>
  );
}
