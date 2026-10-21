import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { ListRow } from "@/components/mail/list-row";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { clockTime, timeUntil } from "@/mail/mail-time";
import { summarizeScheduled } from "@/mail/scheduled-summary";

export function ScheduledSendRow({
  cursorShown,
  first = false,
  now,
  selected,
  send,
  timeZone,
}: {
  readonly cursorShown: boolean;
  readonly first?: boolean;
  readonly now: Date;
  readonly selected: boolean;
  readonly send: ScheduledSend;
  readonly timeZone: string;
}) {
  const summary = summarizeScheduled(send);
  const [firstTo] = send.to;
  const soon = timeUntil(send.sendAt, now, timeZone);
  return (
    <ListRow
      cursorShown={cursorShown}
      design="row"
      first={first}
      go={{ send: send.id }}
      id={send.id}
      selected={selected}
    >
      <RowSquare tab={null} />
      <ContactAvatar
        className="rounded-[4px]"
        email={firstTo?.email ?? ""}
        name={firstTo?.name ?? firstTo?.email ?? "?"}
        size="row"
      />
      <span className="w-40 shrink-0 truncate font-medium text-[13px] text-ink-muted leading-4">
        {summary.to}
      </span>
      <span className="flex min-w-0 flex-1 gap-1.5 overflow-clip">
        <span className="shrink-0 font-medium text-[13px] text-ink-muted leading-4">
          {summary.subject}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-ink-faint leading-4">
          {summary.preview}
        </span>
      </span>
      <RowChip chip={soon === null ? null : { label: soon, tone: "neutral" }} />
      <span className="w-14 shrink-0 text-right text-ink-faint text-xs leading-4">
        {clockTime(send.sendAt, timeZone)}
      </span>
    </ListRow>
  );
}
