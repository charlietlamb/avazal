import type { EventView } from "@/ledger/api/contract/event";
import { shortSha } from "@/ledger/features/chains/chain-facts";

export const CHECKS = "github.check_suite.completed";

export type CheckOutcome = "failed" | "passed" | "skipped";

const OUTCOME: Readonly<Record<string, CheckOutcome>> = {
  success: "passed",
  failure: "failed",
  timed_out: "failed",
  cancelled: "failed",
  action_required: "failed",
  startup_failure: "failed",
};

export const checkOutcome = (event: EventView): CheckOutcome =>
  OUTCOME[String(event.data?.conclusion)] ?? "skipped";

export const checkedSha = (event: EventView) =>
  event.type === CHECKS ? shortSha(event.data?.sha) : undefined;

export const mixedOutcomes = (run: readonly EventView[]) =>
  run[0]?.type === CHECKS && new Set(run.map(checkOutcome)).size > 1;

export const runFace = (latest: EventView, run: readonly EventView[]) =>
  mixedOutcomes(run)
    ? {
        ...latest,
        data: Object.fromEntries(
          Object.entries(latest.data ?? {}).filter(
            ([key]) => key !== "conclusion"
          )
        ),
      }
    : latest;
