import type { InfiniteData } from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { LogPage } from "@/ledger/api/contract/log";

export type LogPages = InfiniteData<LogPage, string>;

const newestFirst = (a: EventView, b: EventView) =>
  b.occurredAt.localeCompare(a.occurredAt) || (a.id < b.id ? 1 : -1);

export const logEvents = (data: LogPages): EventView[] => {
  const seen = new Set<string>();
  return data.pages
    .flatMap((page) => page.items)
    .filter((event) => !seen.has(event.id) && Boolean(seen.add(event.id)))
    .toSorted(newestFirst);
};

export const mergeLogHead = (
  data: LogPages | undefined,
  head: LogPage
): LogPages | "gap" | undefined => {
  const [first, ...older] = data?.pages ?? [];
  if (!(data && first)) {
    return data;
  }
  const known = new Map(
    data.pages.flatMap((page) => page.items.map((event) => [event.id, event]))
  );
  const added = head.items.filter((event) => !known.has(event.id));
  if (added.length === head.items.length && head.nextCursor !== null) {
    return "gap";
  }
  const fresh = new Map(
    head.items
      .filter((event) => {
        const held = known.get(event.id);
        return held && JSON.stringify(held) !== JSON.stringify(event);
      })
      .map((event) => [event.id, event])
  );
  if (
    added.length === 0 &&
    fresh.size === 0 &&
    first.asOfSeq === head.asOfSeq
  ) {
    return data;
  }
  const refreshed = (page: LogPage) =>
    page.items.map((event) => fresh.get(event.id) ?? event);
  return {
    ...data,
    pages: [
      {
        ...first,
        asOfSeq: head.asOfSeq,
        items: [...added, ...refreshed(first)].toSorted(newestFirst),
      },
      ...older.map((page) => ({ ...page, items: refreshed(page) })),
    ],
  };
};
