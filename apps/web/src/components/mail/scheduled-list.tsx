import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { useQuery } from "@tanstack/react-query";
import { RetryMessage } from "@/components/mail/retry-message";
import { ScheduledSendRow } from "@/components/mail/scheduled-send-row";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import { scheduledQuery } from "@/mail/mail-queries";

export function ScheduledList({
  empty,
  now,
  selectedId,
  sends,
}: {
  readonly empty: string;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly sends: readonly ScheduledSend[] | null;
}) {
  const timeZone = browserTimeZone();
  const { error } = useQuery(scheduledQuery());
  if (sends === null && error) {
    return (
      <div className="px-3 py-2.5">
        <RetryMessage error={error} subject="scheduled sends" />
      </div>
    );
  }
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
          cursorShown={selectedId === null}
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
