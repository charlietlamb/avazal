import { ListEndError } from "@/ledger/components/list-end/list-end-error";
import { LogRowsSkeleton } from "@/ledger/features/log/log-rows-skeleton";
import type { LogListEndState } from "@/ledger/features/log/use-log-list";

export function LogListEnd({
  state,
  onRetry,
}: {
  readonly onRetry: () => void;
  readonly state: LogListEndState;
}) {
  if (state === "loading") {
    return <LogRowsSkeleton />;
  }
  if (state === "error") {
    return (
      <ListEndError label="Couldn't load older events" onRetry={onRetry} />
    );
  }
  return (
    <div className="flex h-8.5 items-center px-2 text-ink-faint text-xs/4">
      No earlier events
    </div>
  );
}
