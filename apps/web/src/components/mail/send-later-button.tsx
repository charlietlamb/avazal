import { Button } from "@avazal/ui/components/button";
import { ClockIcon } from "@phosphor-icons/react";
import { SendLaterMenu } from "@/components/mail/send-later-menu";

export function SendLaterButton({
  disabled,
  onSchedule,
}: {
  readonly disabled: boolean;
  readonly onSchedule: (at: Date) => void;
}) {
  return (
    <SendLaterMenu
      disabled={disabled}
      heading="Send later"
      onPick={onSchedule}
      trigger={
        <Button
          aria-label="Send later"
          className="data-popup-open:bg-selected data-popup-open:text-ink-secondary"
          size="mail-icon"
          variant="quiet"
        >
          <ClockIcon />
        </Button>
      }
    />
  );
}
