import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { List } from "@avazal/ui/components/list";
import { clock12, timeUntil } from "@avazal/ui/lib/time-label";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailRow } from "@/components/mail/mail-row";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { summarizeScheduled } from "@/mail/scheduled-summary";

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
        size="row"
      />
      <span className="w-40 shrink-0 truncate font-medium text-ink-muted text-label leading-4">
        {summary.to}
      </span>
      <span className="flex min-w-0 flex-1 gap-1.5 overflow-clip">
        <span className="shrink-0 font-medium text-ink-muted text-label leading-4">
          {summary.subject}
        </span>
        <List.Text className="text-ink-faint leading-4">
          {summary.preview}
        </List.Text>
      </span>
      <RowChip chip={soon === null ? null : { label: soon, tone: "neutral" }} />
      <RowTime>{clock12(send.sendAt, timeZone)}</RowTime>
    </MailRow>
  );
}
