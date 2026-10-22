import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { Button } from "@avazal/ui/components/button";
import { ClockIcon } from "@phosphor-icons/react";
import { useImperativeHandle } from "react";
import { CARD } from "@/components/mail/draft-card";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { ReaderBackRow } from "@/components/mail/reader-back-row";
import { ReaderFooter } from "@/components/mail/reader-footer";
import { ReaderFrame } from "@/components/mail/reader-frame";
import { ReaderSubject } from "@/components/mail/reader-subject";
import { TextBlocks } from "@/components/mail/text-blocks";
import { recipientNames } from "@/mail/addresses";
import { expandedTime } from "@/mail/mail-time";
import { footerHints } from "@/mail/reader-hints";
import type { ReaderPosition } from "@/mail/reader-position";
import { scheduledRecipients } from "@/mail/scheduled-summary";
import { useScheduledHandle } from "@/mail/use-mail-ui";
import { useScheduledActions } from "@/mail/use-scheduled-actions";

const SCHEDULED_HINTS = footerHints({ kind: "scheduled" });

export function ScheduledReader({
  backLabel,
  now,
  position,
  send,
}: {
  readonly backLabel: string;
  readonly now: Date;
  readonly position: ReaderPosition | null;
  readonly send: ScheduledSend;
}) {
  const actions = useScheduledActions(send.id);
  const handle = useScheduledHandle();
  useImperativeHandle(handle, () => ({
    cancel: () => {
      if (!actions.busy) {
        actions.cancel();
      }
    },
    reschedule: actions.reschedule,
    sendNow: () => {
      if (!actions.busy) {
        actions.sendNow();
      }
    },
  }));
  return (
    <ReaderFrame
      footer={
        <ReaderFooter hints={SCHEDULED_HINTS} onSchedule={actions.reschedule} />
      }
    >
      <ReaderBackRow label={backLabel} position={position} />
      <ReaderSubject subject={send.subject} />
      <section
        aria-label="Scheduled email"
        className={CARD}
        data-design="draft-card"
      >
        <div className="flex h-10 shrink-0 items-center gap-2 border-border-subtle border-b-[0.5px] px-3.5">
          <span className="shrink-0 text-ink-faint text-xs leading-4">To</span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink-secondary leading-4">
            {recipientNames(scheduledRecipients(send))}
          </span>
          <ClockIcon className="size-[13px] shrink-0 text-ink-faint" />
          <time
            className="shrink-0 text-ink-faint text-xs tabular-nums leading-4"
            dateTime={send.sendAt.toISOString()}
          >
            {expandedTime(send.sendAt, now)}
          </time>
        </div>
        <div className="flex flex-col gap-3.5 p-3.5 text-[14px] text-ink-body leading-[22px] [overflow-wrap:anywhere]">
          <TextBlocks text={send.body} />
          <MessageAttachments attachments={send.attachments} messageId={null} />
        </div>
        <div className="flex items-center gap-2 px-3.5 pb-3.5">
          <Button
            className="h-7 bg-selected font-medium text-ink hover:bg-alpha-8"
            disabled={actions.busy}
            onClick={actions.edit}
            size="mail-sm"
            variant="ghost"
          >
            Edit
          </Button>
        </div>
      </section>
    </ReaderFrame>
  );
}
