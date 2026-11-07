import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { useQuery } from "@tanstack/react-query";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadList } from "@/components/mail/thread-list";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import { orderedRows } from "@/mail/list-items";
import { scheduledQuery } from "@/mail/mail-queries";
import { type MailView, viewKey } from "@/mail/mail-view";

export function ScheduledList({
  empty,
  now,
  sends,
  view,
}: {
  readonly empty: string;
  readonly now: Date;
  readonly sends: readonly ScheduledSend[] | null;
  readonly view: MailView;
}) {
  const { error } = useQuery(scheduledQuery());
  if (sends === null && error) {
    return (
      <div className="px-3 py-2.5">
        <RetryMessage error={error} subject="scheduled sends" />
      </div>
    );
  }
  if (sends === null) {
    return <ThreadRowSkeletons view={view} />;
  }
  return (
    <ThreadList
      empty={empty}
      labels={[]}
      loaded={sends.length}
      now={now}
      pending={false}
      rows={orderedRows(view, [], [], sends)}
      view={view}
      viewKey={viewKey(view)}
    />
  );
}
