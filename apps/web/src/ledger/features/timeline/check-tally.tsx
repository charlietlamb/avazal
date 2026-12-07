import { cn } from "@avazal/ui/lib/utils";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { outcomeCounts } from "@/ledger/features/timeline/check-list";
import {
  CHECK_STATE,
  type CheckOutcome,
} from "@/ledger/features/timeline/check-outcome";

export function CheckTally({
  outcomes,
}: {
  readonly outcomes: readonly CheckOutcome[];
}) {
  return (
    <span className="flex shrink-0 items-center gap-2 text-ink-faint text-xs/4 tabular-nums">
      {outcomeCounts(outcomes).map(({ outcome, count }) => (
        <span
          className={cn(
            "flex items-center gap-1",
            outcome === "failed" && "font-medium text-destructive"
          )}
          key={outcome}
          title={`${count} ${outcome}`}
        >
          <StateIcon className="size-3" state={CHECK_STATE[outcome]} />
          {count}
        </span>
      ))}
    </span>
  );
}
