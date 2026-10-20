import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { AttachButton } from "@/components/mail/attach-button";
import { SendButton } from "@/components/mail/send-button";
import { SendLaterButton } from "@/components/mail/send-later-button";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { useMailActions } from "@/mail/mail-actions";

const footerNote = (
  reason: string | null,
  sendFailed: boolean,
  regenerationFailed: boolean
) => {
  if (sendFailed) {
    return "Couldn't send. Try again.";
  }
  if (reason === null && regenerationFailed) {
    return "Couldn't regenerate. Your draft is unchanged.";
  }
  return reason;
};

export function DraftFooter({
  detail,
  onAttach,
  onRegenerate,
  onSchedule,
  onSend,
  reason,
  regenerationFailed,
  sendFailed,
  sending,
  stale,
}: {
  readonly detail: ThreadDetail;
  readonly onAttach: (files: readonly File[]) => void;
  readonly onRegenerate: () => void;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly reason: string | null;
  readonly regenerationFailed: boolean;
  readonly sendFailed: boolean;
  readonly sending: boolean;
  readonly stale: boolean;
}) {
  const { drafts } = useMailActions();
  const discard = useMutation({
    mutationFn: drafts.discard,
    meta: INLINE_ERRORS,
  });
  const draftId = detail.draft?.id;
  const note = discard.isError
    ? "Couldn't discard. Try again."
    : footerNote(reason, sendFailed, regenerationFailed);
  return (
    <div className="flex items-center gap-1.5 px-2.5 pb-2.5">
      <SendButton disabled={stale} onSend={onSend} sending={sending} />
      <SendLaterButton disabled={stale || sending} onSchedule={onSchedule} />
      <p
        aria-live="polite"
        className="min-w-0 flex-1 truncate pl-1.5 text-[13px] text-ink-muted leading-4"
      >
        {note}
      </p>
      {stale ? null : <AttachButton onFiles={onAttach} />}
      {stale ? null : (
        <Button
          disabled={sending}
          onClick={onRegenerate}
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
