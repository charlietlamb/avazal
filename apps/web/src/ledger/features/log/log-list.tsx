import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { itemKey, type LogItem } from "@/ledger/features/log/group-events";
import { LogChainFocusProvider } from "@/ledger/features/log/log-chain-focus";
import { LogEmpty } from "@/ledger/features/log/log-empty";
import { LogListItem } from "@/ledger/features/log/log-list-item";
import { useLogItems, useSourceOf } from "@/ledger/features/log/use-log-events";
import {
  useLogSearch,
  useOpenEvent,
} from "@/ledger/features/log/use-log-search";

const PREFETCH_DISTANCE = 30;
const ROW_HEIGHT = 34;
const DAY_HEIGHT = 36;
const DAY_GAP = 8;
const FIRST_CHAIN_HEIGHT = 40;
const CHAIN_HEIGHT = 52;

const sizeOf = (item: LogItem | undefined, first: boolean) => {
  if (item?.kind === "day") {
    return first ? DAY_HEIGHT : DAY_HEIGHT + DAY_GAP;
  }
  if (item?.kind === "chain") {
    return first ? FIRST_CHAIN_HEIGHT : CHAIN_HEIGHT;
  }
  return ROW_HEIGHT;
};

export function LogList({
  onClearFilters,
}: {
  readonly onClearFilters: () => void;
}) {
  const { search } = useLogSearch();
  const {
    data: items,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useLogItems();
  const sourceOf = useSourceOf();
  const onOpen = useOpenEvent();
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadMore = (instance: Virtualizer<HTMLDivElement, Element>) => {
    const last = instance.getVirtualItems().at(-1);
    if (
      last &&
      last.index >= items.length - PREFETCH_DISTANCE &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      fetchNextPage();
    }
  };

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => itemKey(items[index] as (typeof items)[number]),
    estimateSize: (index) => sizeOf(items[index], index === 0),
    overscan: 12,
    onChange: loadMore,
  });

  const openIndex = items.findIndex(
    (item) => item.kind === "event" && item.event.id === search.open
  );
  useEffect(() => {
    if (openIndex >= 0) {
      virtualizer.scrollToIndex(openIndex);
    }
  }, [openIndex, virtualizer]);

  if (items.length === 0) {
    return <LogEmpty onClearFilters={onClearFilters} />;
  }

  const list = (
    <div
      className="min-h-0 grow basis-0 overflow-y-auto px-6 pt-1 [scrollbar-width:none]"
      ref={scrollRef}
    >
      <div
        className="relative w-full"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((virtual) => {
          const item = items[virtual.index];
          if (!item) {
            return null;
          }
          return (
            <div
              className="absolute top-0 left-0 w-full"
              data-index={virtual.index}
              key={virtual.key}
              ref={virtualizer.measureElement}
              style={{ transform: `translateY(${virtual.start}px)` }}
            >
              <LogListItem
                first={virtual.index === 0}
                item={item}
                onOpen={onOpen}
                openId={search.open}
                sourceOf={sourceOf}
              />
            </div>
          );
        })}
      </div>
    </div>
  );

  return search.view === "chains" ? (
    list
  ) : (
    <LogChainFocusProvider>{list}</LogChainFocusProvider>
  );
}
