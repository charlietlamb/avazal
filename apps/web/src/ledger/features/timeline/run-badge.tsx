import type { EventView } from "@/ledger/api/contract/event";
import {
  checkOutcome,
  isCheckRun,
} from "@/ledger/features/timeline/check-outcome";
import { CheckTally } from "@/ledger/features/timeline/check-tally";
import { RunCount } from "@/ledger/features/timeline/run-count";

export function RunBadge({ run }: { readonly run: readonly EventView[] }) {
  return isCheckRun(run) ? (
    <CheckTally outcomes={run.map(checkOutcome)} />
  ) : (
    <RunCount count={run.length} />
  );
}
