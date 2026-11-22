import { Database } from "@avazal/db/client";
import { Clock, Effect, Option } from "effect";
import {
  completedAtSource,
  completionField,
  makeWorkCompletionSource,
} from "../routes/work-completion-source";
import type { CompletionRow } from "../routes/work-completion-store";
import { delayUntilDue } from "./due-wakes";
import { workCompletionLease } from "./work-completion-lease";

const RETRY_FLOOR = "5 seconds";
const currentTime = Clock.currentTimeMillis.pipe(
  Effect.map((now) => new Date(now))
);
const bounded = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.either, Effect.timeoutOption("20 seconds"));

export const makeWorkCompletionWorker = Effect.gen(function* () {
  const db = yield* Database;
  const source = yield* makeWorkCompletionSource;
  const leases = workCompletionLease(db);

  const inspect = (op: CompletionRow) =>
    Effect.gen(function* () {
      const result = yield* bounded(source.read(op));
      const live = Option.getOrUndefined(result);
      const matches =
        live?._tag === "Right" &&
        completionField(live.right.source) === op.fieldId &&
        completedAtSource(live.right.task, op.fieldId) === op.desired;
      yield* leases.settle(op, matches ? "verified" : "unknown", false, null);
    });

  const execute = (
    op: CompletionRow,
    live: Effect.Effect.Success<ReturnType<typeof source.read>>
  ) =>
    Effect.gen(function* () {
      if (completionField(live.source) !== op.fieldId) {
        yield* leases.settle(op, "failed", false, null);
        return;
      }
      if (completedAtSource(live.task, op.fieldId) === op.desired) {
        yield* leases.settle(op, "verified", false, null);
        return;
      }
      const write = Option.getOrUndefined(
        yield* bounded(source.update(op, live))
      );
      if (
        write?._tag === "Right" &&
        write.right.sourceWorkspaceId === live.row.sourceWorkspaceId &&
        completedAtSource(write.right, op.fieldId) === op.desired
      ) {
        yield* leases.settle(op, "verified", true, null);
        return;
      }
      if (
        write?._tag === "Left" &&
        (write.left._tag !== "Rejected" || !write.left.outcome)
      ) {
        yield* leases.settle(op, "failed", false, null);
        return;
      }
      yield* leases.settle(op, "unknown", false, yield* currentTime);
    });

  const process = (record: CompletionRow) =>
    Effect.gen(function* () {
      if (record.state !== "queued") {
        const claimed = yield* leases.claim(record, yield* currentTime);
        if (claimed) {
          yield* inspect(claimed);
        }
        return;
      }
      const live = Option.getOrUndefined(yield* bounded(source.read(record)));
      const claimed = yield* leases.claim(record, yield* currentTime);
      if (!claimed) {
        return;
      }
      if (live?._tag !== "Right") {
        yield* leases.settle(claimed, "failed", false, null);
        return;
      }
      yield* execute(claimed, live.right);
    }).pipe(
      Effect.withSpan("WorkCompletionWorker.process", {
        attributes: { operationId: record.id },
      })
    );

  const recover = () =>
    Effect.gen(function* () {
      const due = yield* leases.due(yield* currentTime);
      yield* Effect.forEach(
        due,
        (op) => process(op).pipe(Effect.ignoreLogged),
        {
          concurrency: 4,
          discard: true,
        }
      );
      return delayUntilDue(yield* currentTime, RETRY_FLOOR, [
        yield* leases.nextDue(),
      ]);
    }).pipe(Effect.withSpan("WorkCompletionWorker.recover"));
  const processId = (id: string) =>
    Effect.gen(function* () {
      const op = yield* leases.read(id);
      if (op?.dueAt && op.dueAt <= (yield* currentTime)) {
        yield* process(op);
      }
    }).pipe(Effect.withSpan("WorkCompletionWorker.processId"));
  return { processId, recover };
});
