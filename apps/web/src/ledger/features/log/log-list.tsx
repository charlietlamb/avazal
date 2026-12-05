import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { itemKey } from "@/ledger/features/log/group-events";
import { LogDayHeader } from "@/ledger/features/log/log-day-header";
import { LogEmpty } from "@/ledger/features/log/log-empty";
import { LogRow } from "@/ledger/features/log/log-row";
import { useLogItems, useSourceOf } from "@/ledger/features/log/use-log-events";
import {
  useLogSearch,
  useOpenEvent,
} from "@/ledger/features/log/use-log-search";

const PREFETCH_DISTANCE = 30;
const ROW_HEIGHT = 34;
const DAY_HEIGHT = 36;
const DAY_GAP = 8;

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
    estimateSize: (index) => {
      if (items[index]?.kind !== "day") {
        return ROW_HEIGHT;
      }
      return index === 0 ? DAY_HEIGHT : DAY_HEIGHT + DAY_GAP;
    },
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

  return (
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
              {item.kind === "day" ? (
                <div className={virtual.index === 0 ? undefined : "pt-2"}>
                  <LogDayHeader label={item.label} />
                </div>
              ) : (
                <LogRow
                  event={item.event}
                  onOpen={onOpen}
                  selected={item.event.id === search.open}
                  source={sourceOf(item.event)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
