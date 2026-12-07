import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { itemKey, type LogItem } from "@/ledger/features/log/group-events";
import { useLogItems } from "@/ledger/features/log/use-log-events";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

const FETCH_AHEAD_ROWS = 300;
const ROW_HEIGHT = 34;
const DAY_HEIGHT = 36;
const DAY_GAP = 8;
const FIRST_CHAIN_HEIGHT = 40;
const CHAIN_HEIGHT = 52;

export type LogListEndState = "loading" | "error" | "done";

const sizeOf = (item: LogItem | undefined, first: boolean) => {
  if (item?.kind === "day") {
    return first ? DAY_HEIGHT : DAY_HEIGHT + DAY_GAP;
  }
  if (item?.kind === "chain") {
    return first ? FIRST_CHAIN_HEIGHT : CHAIN_HEIGHT;
  }
  return ROW_HEIGHT;
};

export function useLogList() {
  const { search } = useLogSearch();
  const {
    data: items,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
  } = useLogItems();
  const scrollRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => itemKey(items[index] as LogItem),
    estimateSize: (index) => sizeOf(items[index], index === 0),
    overscan: 12,
  });

  const rows = virtualizer.getVirtualItems();
  const lastIndex = rows.at(-1)?.index ?? 0;
  const fetchAhead =
    hasNextPage &&
    !isFetching &&
    !isFetchNextPageError &&
    items.length - lastIndex < FETCH_AHEAD_ROWS;
  useEffect(() => {
    if (fetchAhead) {
      fetchNextPage();
    }
  }, [fetchAhead, fetchNextPage]);

  const openIndex = items.findIndex(
    (item) => item.kind === "event" && item.event.id === search.open
  );
  useEffect(() => {
    if (openIndex >= 0) {
      virtualizer.scrollToIndex(openIndex);
    }
  }, [openIndex, virtualizer]);

  let end: LogListEndState = "done";
  if (isFetchNextPageError) {
    end = "error";
  } else if (hasNextPage) {
    end = "loading";
  }

  return {
    items,
    rows,
    size: virtualizer.getTotalSize(),
    measure: virtualizer.measureElement,
    scrollRef,
    end,
    open: search.open,
    chains: search.view === "chains",
    retry: () => fetchNextPage(),
  };
}
