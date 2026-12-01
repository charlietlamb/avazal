import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { weekdayClock } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { use } from "react";
import { RecipientFace } from "@/components/mail/list/rows/recipient-face";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ScheduledRowActions } from "@/components/mail/list/rows/scheduled-row-actions";
import { RowFace } from "@/components/mail/row-face/row-face";
import { MailRow } from "@/components/mail/shell/mail-row";
import { RestingRowContext } from "@/mail/list/resting-row";
import { summarizeScheduled } from "@/mail/sending/schedule/scheduled-summary";

export function ScheduledSendRow({
  send,
  timeZone,
}: {
  readonly send: ScheduledSend;
  readonly timeZone: string;
}) {
  const summary = summarizeScheduled(send);
  const next = use(RestingRowContext) === send.id;
  return (
    <MailRow
      go={{ send: send.id }}
      id={send.id}
      label={`${summary.to}, ${summary.subject}`}
    >
      <RecipientFace
        recipients={send.to.map(({ email, name }) => ({
          email,
          name: name ?? email,
        }))}
      />
      <RowFace.Summary>
        <RowFace.Subject className="text-ink-muted">
          {summary.subject}
        </RowFace.Subject>
        <RowFace.Preview>{summary.preview}</RowFace.Preview>
      </RowFace.Summary>
      <RowChipLane className="w-auto min-w-26">
        <ScheduledRowActions id={send.id} />
      </RowChipLane>
      <RowTime
        className={cn("w-22 font-medium", next ? "text-ink" : "text-ink-muted")}
      >
        {weekdayClock(send.sendAt, timeZone)}
      </RowTime>
    </MailRow>
  );
}
