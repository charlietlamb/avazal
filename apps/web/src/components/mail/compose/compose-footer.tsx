import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { TrashIcon } from "@phosphor-icons/react";
import { AttachButton } from "@/components/mail/compose/attach-button";
import { SendButton } from "@/components/mail/compose/send-button";
import { SendLaterMenu } from "@/components/mail/sending/send-later-menu";

export function ComposeFooter({
  notice,
  onAttach,
  onDiscard,
  onSchedule,
  onSend,
  ready,
  sending,
}: {
  readonly notice: string | null;
  readonly onAttach: (files: readonly File[]) => void;
  readonly onDiscard: () => void;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly ready: boolean;
  readonly sending: boolean;
}) {
  return (
    <div className="flex items-center gap-0.5 pr-2 pb-2.5 pl-2.5">
      <span className="mr-1 flex">
        <SendButton disabled={!ready} onSend={onSend} sending={sending} />
      </span>
      <SendLaterMenu
        disabled={sending}
        heading="Send later"
        onPick={onSchedule}
        trigger={
          <Button
            className="px-2 data-popup-open:text-ink"
            size="mail"
            variant="quiet"
          >
            Send later
          </Button>
        }
      />
      <p
        aria-live="polite"
        className="min-w-0 flex-1 truncate pl-1.5 text-ink-muted text-xs leading-4"
      >
        {notice}
      </p>
      <AttachButton onFiles={onAttach} />
      <IconButton
        aria-label="Discard draft"
        disabled={sending}
        look="mail-quiet"
        onClick={onDiscard}
      >
        <TrashIcon />
      </IconButton>
    </div>
  );
}
