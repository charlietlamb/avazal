import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Button } from "@avazal/ui/components/button";
import { ClockIcon } from "@phosphor-icons/react";
import { SendLaterMenu } from "@/components/mail/send-later-menu";
import { sendsAt } from "@/mail/schedule-label";
import { useScheduledActions } from "@/mail/use-scheduled-actions";

export function ScheduledBanner({ send }: { readonly send: ScheduledSend }) {
  const actions = useScheduledActions(send.id);
  return (
    <div className="flex min-h-10 shrink-0 items-center gap-2.5 border-border border-b bg-brand/6 py-1.5 pr-2.5 pl-3.5">
      <ClockIcon className="size-4 shrink-0 text-brand-text" weight="fill" />
      <p className="min-w-0 flex-1 font-medium text-[13px] text-ink tabular-nums leading-4">
        {sendsAt(send.sendAt, browserTimeZone())}
      </p>
      <SendLaterMenu
        disabled={actions.busy}
        heading="Reschedule to"
        onPick={actions.reschedule}
        trigger={
          <Button
            className="data-popup-open:bg-selected"
            size="mail-sm"
            variant="line"
          >
            Reschedule
          </Button>
        }
      />
      <Button
        disabled={actions.busy}
        onClick={actions.edit}
        size="mail-sm"
        variant="line"
      >
        Edit
      </Button>
      <Button
        disabled={actions.busy}
        onClick={actions.cancel}
        size="mail-sm"
        variant="quiet"
      >
        Cancel send
      </Button>
    </div>
  );
}
