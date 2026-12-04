import { Clock, Duration, Effect, FiberSet, Option } from "effect";
import { LEASE, makeFollow } from "./run-follow";
import { RunReplies } from "./run-replies";
import { RunSessions } from "./run-sessions";
import { RunWake } from "./run-wake";
import type { WatchedRun } from "./watched-run";
import { WatchedRuns } from "./watched-runs";

const CLAIM_RETRY = Duration.seconds(5);
const CLAIM_LIMIT = 20;

export const makeRunWatcher = Effect.gen(function* () {
  const store = yield* WatchedRuns;
  const { sessionOf } = yield* RunSessions;
  const replies = yield* RunReplies;
  const wake = yield* RunWake;
  const owner = yield* Effect.sync(() => crypto.randomUUID());
  const fibers = yield* FiberSet.make();
  const watching = new Set<string>();
  const { fail, follow } = yield* makeFollow(owner);

  const stopWith = (row: WatchedRun, detail: string) =>
    Effect.zipRight(fail(row, detail), store.release(row.id, owner, false));

  const begin = (row: WatchedRun) =>
    Effect.flatMap(
      sessionOf(row),
      Option.match({
        onNone: () => stopWith(row, "The agent key for this run was removed."),
        onSome: ({ events }) => {
          if (events === undefined) {
            return store.release(row.id, owner, false);
          }
          return row.externalId === null
            ? stopWith(row, "The agent never accepted this run.")
            : follow(
                row,
                events(row.externalId, Option.fromNullable(row.cursor))
              );
        },
      })
    );

  const watch = (row: WatchedRun) =>
    begin(row).pipe(
      Effect.catchAllCause((cause) =>
        Effect.logError("agent run watch crashed", cause)
      ),
      Effect.zipRight(replies.refresh(row.id)),
      Effect.ensuring(Effect.sync(() => watching.delete(row.id))),
      Effect.ensuring(wake.nudge),
      Effect.annotateLogs({ runId: row.id, harness: row.harness }),
      Effect.withSpan("RunWatcher.watch")
    );

  const claimPass = store.claim(owner, CLAIM_LIMIT, LEASE).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(
        rows.filter((row) => !watching.has(row.id)),
        (row) => {
          watching.add(row.id);
          return FiberSet.run(fibers, watch(row));
        },
        { discard: true }
      )
    )
  );

  const untilDue = (due: Date) =>
    Effect.map(Clock.currentTimeMillis, (now) =>
      Duration.millis(Math.max(0, due.getTime() - now))
    );

  const tick = claimPass.pipe(
    Effect.zipRight(Effect.suspend(() => store.nextClaimable([...watching]))),
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.succeedNone,
        onSome: (due) => Effect.asSome(untilDue(due)),
      })
    ),
    Effect.catchAllCause((cause) =>
      Effect.logWarning("agent run claim failed", cause).pipe(
        Effect.as(Option.some(CLAIM_RETRY))
      )
    )
  );

  return { tick, wake };
});
