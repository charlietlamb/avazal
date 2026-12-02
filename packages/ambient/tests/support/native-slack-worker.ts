import { NativeRun } from "@avazal/agents/ports/native-run";
import { RunStore } from "@avazal/agents/repositories/run-store";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Duration, Effect, Option } from "effect";

export const WORKER_LEASE = Duration.seconds(60);

export const claimNative = (runId: AgentRunId, leaseOwner: string) =>
  Effect.flatMap(RunStore, (runs) =>
    runs.claim(leaseOwner, 20, WORKER_LEASE)
  ).pipe(
    Effect.map((rows) =>
      Option.fromNullable(rows.find((row) => row.id === runId))
    )
  );

export const nativeStep = Effect.fn("NativeSlackTest.step")(function* (
  runId: AgentRunId,
  leaseOwner = "native-test-worker"
) {
  const runs = yield* RunStore;
  const runner = yield* NativeRun;
  const row = yield* claimNative(runId, leaseOwner).pipe(
    Effect.flatten,
    Effect.orDie
  );
  const next = yield* runner.step(row, leaseOwner);
  if (next !== "wait") {
    yield* runs.release(runId, leaseOwner, next === "continue");
  }
  return next;
});
