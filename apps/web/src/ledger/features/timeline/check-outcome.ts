import type { EventView } from "@/ledger/api/contract/event";
import type { WorkState } from "@/ledger/components/state-icon/work-state";
import { shortSha } from "@/ledger/features/chains/chain-facts";

export const CHECKS = "github.check_suite.completed";
export const CHECK_RUN = "github.check_run.completed";

export type CheckOutcome = "failed" | "passed" | "skipped";

export const CHECK_OUTCOMES: readonly CheckOutcome[] = [
  "failed",
  "passed",
  "skipped",
];

export const CHECK_STATE: Readonly<Record<CheckOutcome, WorkState>> = {
  passed: "done",
  failed: "blocked",
  skipped: "canceled",
};

const OUTCOME: Readonly<Record<string, CheckOutcome>> = {
  success: "passed",
  failure: "failed",
  timed_out: "failed",
  cancelled: "failed",
  action_required: "failed",
  startup_failure: "failed",
};

export const isCheck = (event: EventView) =>
  event.type === CHECKS || event.type === CHECK_RUN;

export const checkOutcome = (event: EventView): CheckOutcome =>
  OUTCOME[String(event.data?.conclusion)] ?? "skipped";

export const checkState = (event: EventView) =>
  isCheck(event) && event.data?.conclusion !== undefined
    ? CHECK_STATE[checkOutcome(event)]
    : undefined;

export const checkedSha = (event: EventView) =>
  isCheck(event) ? shortSha(event.data?.sha) : undefined;

export const mixedOutcomes = (run: readonly EventView[]) =>
  run[0] !== undefined &&
  isCheck(run[0]) &&
  new Set(run.map(checkOutcome)).size > 1;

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
