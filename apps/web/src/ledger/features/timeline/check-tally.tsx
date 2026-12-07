import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import { outcomeCounts } from "@/ledger/features/timeline/check-list";
import type { CheckOutcome } from "@/ledger/features/timeline/check-outcome";

export function CheckTally({
  outcomes,
}: {
  readonly outcomes: readonly CheckOutcome[];
}) {
  return (
    <span
      className="flex h-5 shrink-0 items-center gap-1.5 whitespace-pre text-ink-faint text-xs/4 tabular-nums"
      title={`${outcomes.length} checks`}
    >
      {outcomeCounts(outcomes).map(({ outcome, count }, index) => (
        <Fragment key={outcome}>
          {index > 0 ? (
            <span aria-hidden className="text-ink-subtle">
              ·
            </span>
          ) : null}
          <span
            className={cn(
              "flex items-center gap-1.25",
              outcome === "failed" && "font-medium text-destructive"
            )}
            title={`${count} ${outcome}`}
          >
            {outcome === "failed" ? (
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
            ) : null}
            {count} {outcome}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
