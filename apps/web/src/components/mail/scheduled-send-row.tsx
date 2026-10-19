import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { ClockIcon } from "@phosphor-icons/react";
import { ListRow } from "@/components/mail/list-row";
import { presetTime } from "@/mail/schedule-label";
import { summarizeScheduled } from "@/mail/scheduled-summary";

export function ScheduledSendRow({
  cursorShown,
  now,
  selected,
  send,
  timeZone,
}: {
  readonly cursorShown: boolean;
  readonly now: Date;
  readonly selected: boolean;
  readonly send: ScheduledSend;
  readonly timeZone: string;
}) {
  const summary = summarizeScheduled(send);
  return (
    <ListRow
      cursorShown={cursorShown}
      go={{ send: send.id }}
      id={send.id}
      selected={selected}
    >
      <span className="flex h-4 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="size-1.5 shrink-0" />
          <span className="truncate font-medium text-[13px] text-ink-secondary leading-4">
            {summary.to}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-brand-text text-xs tabular-nums leading-4">
          <ClockIcon className="size-3" weight="bold" />
          {presetTime(send.sendAt, now, timeZone)}
        </span>
      </span>
      <span className="truncate pl-3.5 text-[13px] text-ink-secondary leading-[18px]">
        {summary.subject}
      </span>
      <span className="truncate pl-3.5 text-ink-faint text-xs leading-4">
        {summary.preview}
      </span>
    </ListRow>
  );
}
