import type { SendWarning } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { AttachButton } from "@/components/mail/attach-button";
import { SendButton } from "@/components/mail/send-button";
import { SendLaterButton } from "@/components/mail/send-later-button";
import { SendWarnings } from "@/components/mail/send-warnings";

export function ComposeFooter({
  notice,
  onAttach,
  onDiscard,
  onSchedule,
  onSend,
  sending,
  warnings,
}: {
  readonly notice: string | null;
  readonly onAttach: (files: readonly File[]) => void;
  readonly onDiscard: () => void;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly sending: boolean;
  readonly warnings: readonly SendWarning[];
}) {
  return (
    <footer className="flex shrink-0 flex-col gap-2 pt-3 pr-[120px] pb-5 pl-10">
      <SendWarnings warnings={warnings} />
      <div className="flex items-center gap-1.5">
        <SendButton disabled={false} onSend={onSend} sending={sending} />
        <SendLaterButton disabled={sending} onSchedule={onSchedule} />
        <p
          aria-live="polite"
          className="min-w-0 flex-1 pl-1.5 text-[13px] text-ink-muted leading-4"
        >
          {notice}
        </p>
        <AttachButton onFiles={onAttach} />
        <Button
          disabled={sending}
          onClick={onDiscard}
          size="mail-sm"
          variant="quiet"
        >
          Discard
        </Button>
      </div>
    </footer>
  );
}
