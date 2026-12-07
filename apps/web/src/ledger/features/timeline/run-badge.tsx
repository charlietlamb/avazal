import type { EventView } from "@/ledger/api/contract/event";
import {
  checkOutcome,
  mixedOutcomes,
} from "@/ledger/features/timeline/check-outcome";
import { CheckTally } from "@/ledger/features/timeline/check-tally";
import { RunCount } from "@/ledger/features/timeline/run-count";

export function RunBadge({ run }: { readonly run: readonly EventView[] }) {
  return (
    <>
      {mixedOutcomes(run) ? (
        <CheckTally outcomes={run.map(checkOutcome)} />
      ) : null}
      <RunCount count={run.length} />
    </>
  );
}
