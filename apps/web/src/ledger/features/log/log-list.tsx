import { LogChainFocusProvider } from "@/ledger/features/log/log-chain-focus";
import { LogEmpty } from "@/ledger/features/log/log-empty";
import { LogListEnd } from "@/ledger/features/log/log-list-end";
import { LogListItem } from "@/ledger/features/log/log-list-item";
import { useSourceOf } from "@/ledger/features/log/use-log-events";
import { useLogList } from "@/ledger/features/log/use-log-list";
import { useOpenEvent } from "@/ledger/features/log/use-log-search";

export function LogList({
  onClearFilters,
}: {
  readonly onClearFilters: () => void;
}) {
  const { items, virtualizer, scrollRef, end, open, chains, retry } =
    useLogList();
  const sourceOf = useSourceOf();
  const onOpen = useOpenEvent();

  if (items.length === 0 && end === "done") {
    return <LogEmpty onClearFilters={onClearFilters} />;
  }

  const list = (
    <div
      className="min-h-0 grow basis-0 overflow-y-auto px-6 pt-1 [scrollbar-width:none]"
      data-testid="log-scroll"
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
                openId={open}
                sourceOf={sourceOf}
              />
            </div>
          );
        })}
      </div>
      <LogListEnd onRetry={retry} state={end} />
    </div>
  );

  return chains ? list : <LogChainFocusProvider>{list}</LogChainFocusProvider>;
}
