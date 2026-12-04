import type { RunState } from "@avazal/harnesses/schema/run-state";
import { elapsed } from "@avazal/schema/agents/runs/describe";
import { dayClock } from "@/chat/saved/saved-time";
import type { SharedRunObject } from "@/components/shared/shared-api";

export const runMeta = (run: SharedRunObject, now: Date, timeZone: string) =>
  [
    `Run by ${run.runBy}`,
    dayClock(run.startedAt, now, timeZone),
    elapsed(run.startedAt, run.endedAt ?? now),
  ].join(" · ");

const SETTLED: ReadonlySet<RunState> = new Set(["review", "done"]);

export const isSettled = (state: RunState) => SETTLED.has(state);
