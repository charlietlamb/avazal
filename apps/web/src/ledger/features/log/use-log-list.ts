import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import {
  itemHolds,
  itemKey,
  type LogItem,
} from "@/ledger/features/log/group-events";
import { PLACEHOLDER_EVENTS } from "@/ledger/features/log/log-placeholder-events";
import { useLogRows } from "@/ledger/features/log/log-runs-context";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

const FETCH_AHEAD_ROWS = 300;
const ROW_HEIGHT = 34;
const DAY_HEIGHT = 36;
const DAY_GAP = 8;
const FIRST_CHAIN_HEIGHT = 40;
const CHAIN_HEIGHT = 52;
const END_KEY = "end";

export type LogListEndState = "loading" | "error" | "done";

const sizeOf = (item: LogItem, first: boolean) => {
  if (item.kind === "day") {
    return first ? DAY_HEIGHT : DAY_HEIGHT + DAY_GAP;
  }
  if (item.kind === "chain") {
    return first ? FIRST_CHAIN_HEIGHT : CHAIN_HEIGHT;
  }
  return ROW_HEIGHT;
};

const endSize = (end: LogListEndState) =>
  end === "loading" ? ROW_HEIGHT * PLACEHOLDER_EVENTS.length : ROW_HEIGHT;

export function useLogList() {
  const { search } = useLogSearch();
  const {
    rows: items,
    query: { fetchNextPage, hasNextPage, isFetching, isFetchNextPageError },
  } = useLogRows();
  const scrollRef = useRef<HTMLDivElement>(null);

  let end: LogListEndState = "done";
  if (isFetchNextPageError) {
    end = "error";
  } else if (hasNextPage) {
    end = "loading";
  }

  const virtualizer = useVirtualizer({
    count: items.length + 1,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => {
      const item = items[index];
      return item ? itemKey(item) : END_KEY;
    },
    estimateSize: (index) => {
      const item = items[index];
      return item ? sizeOf(item, index === 0) : endSize(end);
    },
    overscan: 12,
    anchorTo: "end",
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
      fetchNextPage({ cancelRefetch: false });
    }
  }, [fetchAhead, fetchNextPage]);

  const openIndex = items.findIndex((item) => itemHolds(item, search.open));
  const revealed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (openIndex >= 0 && revealed.current !== search.open) {
      revealed.current = search.open;
      virtualizer.scrollToIndex(openIndex);
    }
  }, [openIndex, search.open, virtualizer]);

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
