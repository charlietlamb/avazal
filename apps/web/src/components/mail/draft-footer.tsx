import { cn } from "@avazal/ui/lib/utils";
import { DRAFT_NOTE } from "@/components/mail/draft-note";
import { SendButton } from "@/components/mail/send-button";

export function DraftFooter({
  blocked,
  note,
  onSend,
  sending,
  stale,
}: {
  readonly blocked: boolean;
  readonly note: string | null;
  readonly onSend: () => void;
  readonly sending: boolean;
  readonly stale: boolean;
}) {
  return (
    <div className="flex items-center gap-2 px-3.5 pb-3.5">
      <SendButton
        disabled={stale || blocked}
        onSend={onSend}
        sending={sending}
      />
      <p aria-live="polite" className={cn(DRAFT_NOTE, "text-ink-muted")}>
        {note}
      </p>
    </div>
  );
}
