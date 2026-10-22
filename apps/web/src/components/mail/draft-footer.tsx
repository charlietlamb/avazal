import { cn } from "@avazal/ui/lib/utils";
import { AttachButton } from "@/components/mail/attach-button";
import { SendButton } from "@/components/mail/send-button";

const NOTE = "min-w-0 flex-1 truncate text-xs leading-4";

export function DraftFooter({
  blocked,
  compact,
  note,
  onAttach,
  onSend,
  recipients,
  sending,
  stale,
}: {
  readonly blocked: boolean;
  readonly compact: boolean;
  readonly note: string | null;
  readonly onAttach: (files: readonly File[]) => void;
  readonly onSend: () => void;
  readonly recipients: string;
  readonly sending: boolean;
  readonly stale: boolean;
}) {
  if (compact) {
    return (
      <div className="flex items-center gap-1 pr-2 pb-2 pl-3.5">
        <p aria-live="polite" className={cn(NOTE, "text-ink-faint")}>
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
  return (
    <div className="flex items-center gap-2 px-3.5 pb-3.5">
      <SendButton
        disabled={stale || blocked}
        onSend={onSend}
        sending={sending}
      />
      <p aria-live="polite" className={cn(NOTE, "text-ink-muted")}>
        {note}
      </p>
    </div>
  );
}
