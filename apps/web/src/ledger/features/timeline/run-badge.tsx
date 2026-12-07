import type { EventView } from "@/ledger/api/contract/event";
import { CheckTally } from "@/ledger/features/timeline/check-tally";
import { RunCount } from "@/ledger/features/timeline/run-count";

export function RunBadge({ run }: { readonly run: readonly EventView[] }) {
  return (
    <>
      <CheckTally run={run} />
      <RunCount count={run.length} />
    </>
  );
}
