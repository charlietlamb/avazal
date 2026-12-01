import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { Badge } from "@avazal/ui/components/badge/badge";
import { clock12, timeUntil } from "@avazal/ui/lib/time/time-label";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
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
      <ContactAvatar
        className="rounded-item font-semibold"
        email={firstTo?.email ?? ""}
        name={firstTo?.name ?? firstTo?.email ?? "?"}
        size={20}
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
      <RowChipLane>
        {soon === null ? null : (
          <Badge tone="neutral" variant="state">
            {soon}
          </Badge>
        )}
      </RowChipLane>
      <RowTime>{clock12(send.sendAt, timeZone)}</RowTime>
    </MailRow>
  );
}
