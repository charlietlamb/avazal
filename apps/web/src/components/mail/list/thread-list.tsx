import type { SmartLabel } from "@avazal/schema/mail/ai";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useEffectEvent, useMemo } from "react";
import { ComposeDraftRow } from "@/components/mail/compose/compose-draft-row";
import { threadRowFor } from "@/components/mail/list/rows/thread-row";
import { ThreadRowSkeletons } from "@/components/mail/list/rows/thread-row-skeletons";
import { ThreadListHeading } from "@/components/mail/list/thread-list-heading";
import { ScheduledSendRow } from "@/components/mail/sending/scheduled/scheduled-send-row";
import { MailListProvider } from "@/components/mail/shell/mail-list-provider";
import { useContactPhotos } from "@/contacts/use-contact-photo";
import { browserTimeZone } from "@/lib/browser-time-zone";
import {
  type ListItem,
  type ListRow,
  listLayout,
} from "@/mail/list/list-items";
import { useMoreThreads } from "@/mail/list/use-more-threads";
import { useVirtualRows } from "@/mail/list/use-virtual-rows";
import type { MailView } from "@/mail/state/mail-view";

export function ThreadList({
  empty,
  labels,
  loaded,
  now,
  pending,
  rows,
  view,
  viewKey,
}: {
  readonly empty: string;
  readonly labels: readonly SmartLabel[];
  readonly loaded: number;
  readonly now: Date;
  readonly pending: boolean;
  readonly rows: readonly ListRow[];
  readonly view: MailView;
  readonly viewKey: string;
}) {
  const timeZone = browserTimeZone();
  const { items, ids, heights } = useMemo(
    () => listLayout(view, rows, now, timeZone),
    [view, rows, now, timeZone]
  );
  const photos = useContactPhotos();
  const { list, start, end, padding } = useVirtualRows(ids, heights);
  const more = useMoreThreads(loaded);
  const reachedEnd = !pending && items.length > 0 && end >= items.length;
  const loadMore = useEffectEvent(more.load);
  useEffect(() => {
    if (reachedEnd && !more.loading) {
      loadMore();
    }
  }, [reachedEnd, more.loading]);
  const ThreadRow = threadRowFor(view);
  const renderItem = (item: ListItem, index: number) => {
    switch (item.kind) {
      case "heading":
        return (
          <ThreadListHeading
            heading={item}
            height={heights[index] ?? 0}
            key={item.id}
          />
        );
      case "draft":
        return <ComposeDraftRow draft={item.draft} key={item.id} now={now} />;
      case "scheduled":
        return (
          <ScheduledSendRow
            key={item.id}
            now={now}
            send={item.send}
            timeZone={timeZone}
          />
        );
      default:
        return (
          <ThreadRow
            key={item.id}
            labels={labels}
            now={now}
            photo={photos.get(item.thread.fromEmail.toLowerCase()) ?? null}
            thread={item.thread}
            view={view}
          />
        );
    }
  };
  return (
    <MailListProvider
      resting={items.find((item) => item.kind !== "heading")?.id ?? null}
    >
      {items.length === 0 ? (
        <p className="px-3 py-2.5 text-ink-faint text-label leading-4.5">
          {empty}
        </p>
      ) : null}
      <List
        aria-label="Threads"
        className={cn("px-1.5 transition-opacity", pending && "opacity-60")}
        data-pending={pending || undefined}
        data-view={pending ? undefined : viewKey}
        ref={list}
        style={padding}
      >
        {items
          .slice(start, end)
          .map((item, offset) => renderItem(item, start + offset))}
      </List>
      {more.loading && !pending ? <ThreadRowSkeletons view={view} /> : null}
    </MailListProvider>
  );
}
