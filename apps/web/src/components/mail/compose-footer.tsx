import { Button } from "@avazal/ui/components/button";
import { SendButton } from "@/components/mail/send-button";
import { SendLaterButton } from "@/components/mail/send-later-button";

export function ComposeFooter({
  notice,
  onDiscard,
  onSchedule,
  onSend,
  sending,
}: {
  readonly notice: string | null;
  readonly onDiscard: () => void;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly sending: boolean;
}) {
  return (
    <footer className="flex shrink-0 items-center gap-1.5 pt-3 pr-[120px] pb-5 pl-10">
      <SendButton disabled={false} onSend={onSend} sending={sending} />
      <SendLaterButton disabled={sending} onSchedule={onSchedule} />
      <p
        aria-live="polite"
        className="min-w-0 flex-1 pl-1.5 text-[13px] text-ink-muted leading-4"
      >
        {notice}
      </p>
      <Button
        disabled={sending}
        onClick={onDiscard}
        size="mail-sm"
        variant="quiet"
      >
        Discard
      </Button>
    </footer>
  );
}
