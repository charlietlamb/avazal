import type { SmartLabel } from "@avazal/schema/mail-ai";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useEffectEvent } from "react";
import { ComposeDraftRow } from "@/components/mail/compose-draft-row";
import { ListHeading } from "@/components/mail/list-heading";
import { ScheduledSendRow } from "@/components/mail/scheduled-send-row";
import { ThreadRow } from "@/components/mail/thread-row";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import {
  itemHeight,
  type ListItem,
  type ListRow,
  listItems,
} from "@/mail/list-items";
import type { MailView } from "@/mail/mail-view";
import { useContactPhotos } from "@/mail/use-contact-photos";
import { useMoreThreads } from "@/mail/use-more-threads";
import { useVirtualRows } from "@/mail/use-virtual-rows";

export function ThreadList({
  empty,
  labels,
  loaded,
  now,
  pending,
  rows,
  selectedId,
  view,
  viewKey,
}: {
  readonly empty: string;
  readonly labels: readonly SmartLabel[];
  readonly loaded: number;
  readonly now: Date;
  readonly pending: boolean;
  readonly rows: readonly ListRow[];
  readonly selectedId: string | null;
  readonly view: MailView;
  readonly viewKey: string;
}) {
  const timeZone = browserTimeZone();
  const items = listItems(view, rows, now, timeZone);
  const photos = useContactPhotos();
  const { list, start, end, padding } = useVirtualRows(
    items.map((item) => item.id),
    items.map(itemHeight(view))
  );
  const more = useMoreThreads(loaded);
  const reachedEnd = !pending && items.length > 0 && end >= items.length;
  const loadMore = useEffectEvent(more.load);
  useEffect(() => {
    if (reachedEnd && !more.loading) {
      loadMore();
    }
  }, [reachedEnd, more.loading]);
  const cursorShown = selectedId === null;
  const firstRow = items.find((item) => item.kind !== "heading")?.id;
  const renderItem = (item: ListItem, index: number) => {
    switch (item.kind) {
      case "heading":
        return (
          <ListHeading
            heading={item}
            height={itemHeight(view)(item, index)}
            key={item.id}
          />
        );
      case "draft":
        return (
          <ComposeDraftRow
            cursorShown={cursorShown}
            draft={item.draft}
            first={item.id === firstRow}
            key={item.id}
            now={now}
            selected={item.id === selectedId}
          />
        );
      case "scheduled":
        return (
          <ScheduledSendRow
            cursorShown={cursorShown}
            first={item.id === firstRow}
            key={item.id}
            now={now}
            selected={item.id === selectedId}
            send={item.send}
            timeZone={timeZone}
          />
        );
      default:
        return (
          <ThreadRow
            cursorShown={cursorShown}
            first={item.id === firstRow}
            key={item.id}
            labels={labels}
            now={now}
            photo={photos.get(item.thread.fromEmail.toLowerCase()) ?? null}
            selected={item.id === selectedId}
            thread={item.thread}
            view={view}
          />
        );
    }
  };
  return (
    <>
      {items.length === 0 ? (
        <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
          {empty}
        </p>
      ) : null}
      <ul
        aria-label="Threads"
        className={cn(
          "flex flex-col px-1.5 transition-opacity",
          pending && "opacity-60"
        )}
        data-pending={pending || undefined}
        data-view={pending ? undefined : viewKey}
        ref={list}
        style={padding}
      >
        {items
          .slice(start, end)
          .map((item, offset) => renderItem(item, start + offset))}
      </ul>
      {more.loading && !pending ? <ThreadRowSkeletons view={view} /> : null}
    </>
  );
}
