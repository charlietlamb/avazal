import type { InfiniteData } from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { LogFilters, LogPage, LogTail } from "@/ledger/api/contract/log";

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

export const mergeLogTail = (
  data: LogPages | undefined,
  tail: LogTail,
  filters: LogFilters
): LogPages | undefined => {
  const [head, ...older] = data?.pages ?? [];
  if (
    !(data && head) ||
    (tail.items.length === 0 && head.asOfSeq === tail.nextSeq)
  ) {
    return data;
  }
  const known = new Set(
    data.pages.flatMap((page) => page.items.map((event) => event.id))
  );
  const fresh = tail.items.filter(
    (event) =>
      !known.has(event.id) &&
      (filters.from === undefined || event.occurredAt >= filters.from)
  );
  return {
    ...data,
    pages: [
      {
        ...head,
        asOfSeq: tail.nextSeq,
        items: [...fresh, ...head.items].toSorted(newestFirst),
      },
      ...older,
    ],
  };
};
