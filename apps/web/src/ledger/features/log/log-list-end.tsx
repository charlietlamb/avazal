import { Button } from "@/ledger/components/controls/button";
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
      <div className="flex h-8.5 items-center gap-2 px-2" role="alert">
        <div className="text-ink-muted text-label/4.5">
          Couldn't load older events
        </div>
        <Button onClick={onRetry} variant="ghost">
          Retry
        </Button>
      </div>
    );
  }
  return (
    <div className="flex h-8.5 items-center px-2 text-ink-faint text-xs/4">
      No earlier events
    </div>
  );
}
