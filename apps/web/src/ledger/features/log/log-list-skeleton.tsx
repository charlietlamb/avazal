import { LogDayHeader } from "@/ledger/features/log/log-day-header";
import { LogRowsSkeleton } from "@/ledger/features/log/log-rows-skeleton";

const ROWS = 24;

export function LogListSkeleton() {
  return (
    <div className="skeleton-fade min-h-0 grow basis-0 overflow-hidden px-(--panel-inset) pt-1">
      <LogRowsSkeleton count={ROWS} label="Loading events">
        <LogDayHeader label="Today" />
      </LogRowsSkeleton>
    </div>
  );
}
