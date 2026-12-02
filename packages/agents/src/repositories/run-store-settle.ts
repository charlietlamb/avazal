import { agentRun } from "@avazal/db/schema";
import type { RunOutcome } from "@avazal/schema/agents/runs/run";
import { eq } from "drizzle-orm";
import { Array as Arr, type Cause, Effect, Option } from "effect";
import type { RunSettled } from "../ports/run-settled";
import { runOutcomeOf, type SettledOutcome } from "./run-outcomes";
import type { RunRow } from "./run-rows";
import type { StoreContext } from "./run-store-context";
import type { makeRunEvents } from "./run-store-events";
import type { makeRunReads } from "./run-store-reads";
import { SealedRuns } from "./sealed-rows";

export const contained = Effect.catchAllCause((cause: Cause.Cause<unknown>) =>
  Effect.logError("run settled failed", cause)
);

export const makeSettle = (
  { sealed, patch }: StoreContext,
  { one }: Pick<ReturnType<typeof makeRunReads>, "one">,
  { events }: Pick<ReturnType<typeof makeRunEvents>, "events">,
  runSettled: Option.Option<(typeof RunSettled)["Service"]>
) => {
  const recordOutcome = (
    run: Pick<RunRow, "id" | "organizationId">,
    outcome: RunOutcome
  ) =>
    sealed
      .seal(SealedRuns, [
        { id: run.id, organizationId: run.organizationId, outcome },
      ])
      .pipe(
        Effect.flatMap(([row]) =>
          patch({ outcome: row?.outcome ?? null }, eq(agentRun.id, run.id))
        ),
        Effect.withSpan("RunStore.recordOutcome")
      );

  return Effect.fn("RunStore.settle")(function* (
    runId: string,
    settled: readonly SettledOutcome[]
  ) {
    if (Arr.isEmptyReadonlyArray(settled)) {
      return;
    }
    const run = yield* one(eq(agentRun.id, runId));
    if (Option.isNone(run)) {
      return;
    }
    const { triggerId, organizationId } = run.value;
    if (
      triggerId !== null &&
      settled.some(({ outcome }) => outcome !== "asks")
    ) {
      const envelopes = yield* events(organizationId, runId, 0);
      yield* recordOutcome(
        run.value,
        runOutcomeOf(envelopes.map(({ event }) => event))
      );
    }
    if (Option.isNone(runSettled) || run.value.executor === "native") {
      return;
    }
    yield* Effect.forEach(
      settled,
      ({ outcome, seq }) =>
        runSettled.value
          .settled({ run: run.value, outcome, seq })
          .pipe(contained, Effect.annotateLogs({ runId, seq, outcome })),
      { discard: true }
    );
  });
};
