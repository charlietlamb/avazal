import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { clock12, timeUntil } from "@avazal/ui/lib/time/time-label";
import { RowChip } from "@/components/mail/list/rows/row-chip";
import { RowSquare } from "@/components/mail/list/rows/row-square";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { RowFace } from "@/components/mail/row-face/row-face";
import { MailRow } from "@/components/mail/shell/mail-row";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { summarizeScheduled } from "@/mail/sending/schedule/scheduled-summary";

export function ScheduledSendRow({
  now,
  send,
  timeZone,
}: {
  readonly now: Date;
  readonly send: ScheduledSend;
  readonly timeZone: string;
}) {
  const summary = summarizeScheduled(send);
  const [firstTo] = send.to;
  const soon = timeUntil(send.sendAt, now, timeZone);
  return (
    <MailRow
      go={{ send: send.id }}
      id={send.id}
      label={`${summary.to}, ${summary.subject}`}
    >
      <RowSquare tab={null} />
      <ContactAvatar
        className="rounded-tile"
        email={firstTo?.email ?? ""}
        name={firstTo?.name ?? firstTo?.email ?? "?"}
        size={18}
      />
      <RowFace.Name className="font-medium text-ink-muted">
        {summary.to}
      </RowFace.Name>
      <RowFace.Summary>
        <RowFace.Subject className="text-ink-muted">
          {summary.subject}
        </RowFace.Subject>
        <RowFace.Preview>{summary.preview}</RowFace.Preview>
      </RowFace.Summary>
      <RowChip chip={soon === null ? null : { label: soon, tone: "neutral" }} />
      <RowTime>{clock12(send.sendAt, timeZone)}</RowTime>
    </MailRow>
  );
}
