import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { SendButton } from "@/components/mail/send-button";
import { useMailActions } from "@/mail/mail-actions";

const footerNote = (reason: string | null, sendFailed: boolean) => {
  if (sendFailed) {
    return "Couldn't send. Try again.";
  }
  return reason;
};

export function DraftFooter({
  detail,
  onSend,
  reason,
  sendFailed,
  sending,
  stale,
}: {
  readonly detail: ThreadDetail;
  readonly onSend: () => void;
  readonly reason: string | null;
  readonly sendFailed: boolean;
  readonly sending: boolean;
  readonly stale: boolean;
}) {
  const { drafts } = useMailActions();
  const discard = useMutation({ mutationFn: drafts.discard });
  const draftId = detail.draft?.id;
  const note = discard.isError
    ? "Couldn't discard. Try again."
    : footerNote(reason, sendFailed);
  return (
    <div className="flex items-center gap-1.5 px-2.5 pb-2.5">
      <SendButton disabled={stale} onSend={onSend} sending={sending} />
      <p
        aria-live="polite"
        className="min-w-0 flex-1 truncate pl-1.5 text-[13px] text-ink-muted leading-4"
      >
        {note}
      </p>
      {stale ? null : (
        <Button
          disabled={sending}
          onClick={() => drafts.request(detail)}
          size="mail-sm"
          variant="quiet"
        >
          Regenerate
        </Button>
      )}
      <Button
        disabled={sending || discard.isPending || !draftId}
        onClick={() => draftId && discard.mutate(draftId)}
        size="mail-sm"
        variant="quiet"
      >
        Discard
      </Button>
    </div>
  );
}
