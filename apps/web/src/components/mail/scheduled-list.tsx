import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { ScheduledSendRow } from "@/components/mail/scheduled-send-row";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";

export function ScheduledList({
  cursor,
  empty,
  now,
  selectedId,
  sends,
}: {
  readonly cursor: string | null;
  readonly empty: string;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly sends: readonly ScheduledSend[] | null;
}) {
  const highlighted = selectedId ?? cursor;
  const timeZone = browserTimeZone();
  if (sends === null) {
    return <ThreadRowSkeletons />;
  }
  if (sends.length === 0) {
    return (
      <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
        {empty}
      </p>
    );
  }
  return (
    <ul aria-label="Scheduled sends" className="flex flex-col">
      {sends.map((send) => (
        <ScheduledSendRow
          focused={send.id === highlighted}
          key={send.id}
          now={now}
          selected={send.id === selectedId}
          send={send}
          timeZone={timeZone}
        />
      ))}
    </ul>
  );
}
