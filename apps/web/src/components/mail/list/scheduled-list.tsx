import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { useQuery } from "@tanstack/react-query";
import { ListError } from "@/components/mail/list/list-error";
import { ThreadRowSkeletons } from "@/components/mail/list/rows/thread-row-skeletons";
import { ThreadList } from "@/components/mail/list/thread-list";
import { scheduledQuery } from "@/mail/data/mail-queries";
import { orderedRows } from "@/mail/list/list-items";
import { type MailView, viewKey } from "@/mail/state/mail-view";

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
    return <ListError error={error} subject="scheduled sends" />;
  }
  if (sends === null) {
    return <ThreadRowSkeletons />;
  }
  return (
    <ThreadList
      empty={empty}
      loaded={sends.length}
      now={now}
      pending={false}
      rows={orderedRows([], [], sends)}
      view={view}
      viewKey={viewKey(view)}
    />
  );
}
