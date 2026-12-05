import type { InfiniteData } from "@tanstack/react-query";
import type { LogFilters, LogPage, LogTail } from "@/ledger/api/contract/log";

export type LogPages = InfiniteData<LogPage, string | undefined>;

const newestFirst = (
  a: LogPage["items"][number],
  b: LogPage["items"][number]
) => b.occurredAt.localeCompare(a.occurredAt);

export const mergeLogTail = (
  data: LogPages | undefined,
  tail: LogTail,
  filters: LogFilters
): LogPages | undefined => {
  const [head, ...older] = data?.pages ?? [];
  if (!(data && head)) {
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
