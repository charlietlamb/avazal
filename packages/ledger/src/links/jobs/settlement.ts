import { Duration } from "effect";
import { later } from "../../db/lease-clock";

export interface Settlement {
  readonly dueAt?: Date;
  readonly error: string | null;
  readonly reason: "safeguard" | "judge_failed" | "judge_down" | null;
  readonly state: "done" | "pending" | "skipped";
}

const RETRY = Duration.minutes(1);

export const settlementOf = (
  judged: { readonly failed?: string; readonly skipped: boolean },
  {
    attempts,
    maxAttempts,
    now,
  }: {
    readonly attempts: number;
    readonly maxAttempts: number;
    readonly now: Date;
  }
): Settlement => {
  if (judged.skipped) {
    return { state: "skipped", reason: "safeguard", error: null };
  }
  if (judged.failed === undefined) {
    return { state: "done", reason: null, error: null };
  }
  return attempts < maxAttempts
    ? {
        state: "pending",
        reason: "judge_failed",
        error: judged.failed,
        dueAt: later(now, Duration.times(RETRY, 2 ** (attempts - 1))),
      }
    : { state: "skipped", reason: "judge_down", error: judged.failed };
};
