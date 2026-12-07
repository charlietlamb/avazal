import { LogChainHeader } from "@/ledger/features/log/log-chain-header";
import { LogDayHeader } from "@/ledger/features/log/log-day-header";
import { LogRowsSkeleton } from "@/ledger/features/log/log-rows-skeleton";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

const ROWS = 24;

export function LogListSkeleton() {
  const { search } = useLogSearch();
  return (
    <div className="skeleton-fade min-h-0 grow basis-0 overflow-hidden px-6 pt-1">
      <LogRowsSkeleton count={ROWS} label="Loading events">
        {search.view === "chains" ? (
          <LogChainHeader count={ROWS} first />
        ) : (
          <LogDayHeader label="Today" />
        )}
      </LogRowsSkeleton>
    </div>
  );
}
