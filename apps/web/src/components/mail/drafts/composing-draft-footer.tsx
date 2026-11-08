import { cn } from "@avazal/ui/lib/utils";
import { AttachButton } from "@/components/mail/compose/attach-button";
import { SendButton } from "@/components/mail/compose/send-button";
import { DRAFT_NOTE } from "@/components/mail/drafts/draft-note";

export function ComposingDraftFooter({
  blocked,
  note,
  onAttach,
  onSend,
  recipients,
  sending,
  stale,
}: {
  readonly blocked: boolean;
  readonly note: string | null;
  readonly onAttach: (files: readonly File[]) => void;
  readonly onSend: () => void;
  readonly recipients: string;
  readonly sending: boolean;
  readonly stale: boolean;
}) {
  return (
    <div className="flex items-center gap-1 pr-2 pb-2 pl-3.5">
      <p aria-live="polite" className={cn(DRAFT_NOTE, "text-ink-faint")}>
        {note ?? recipients}
      </p>
      <AttachButton onFiles={onAttach} />
      <SendButton
        disabled={stale || blocked}
        onSend={onSend}
        sending={sending}
      />
    </div>
  );
}
