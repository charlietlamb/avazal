import type { TriggerRun } from "@/api/contract/trigger";
import { RunFailureDetails } from "@/features/triggers/run-failure-details";
import { RunLine } from "@/features/triggers/run-line";

export function HistoryRun({ run }: { readonly run: TriggerRun }) {
  if (run.failure === undefined) {
    return <RunLine run={run} variant="history" />;
  }
  return (
    <div className="flex flex-col rounded-md bg-alpha-4 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
      <RunLine expanded run={run} variant="history" />
      <RunFailureDetails failure={run.failure} run={run} />
    </div>
  );
}
