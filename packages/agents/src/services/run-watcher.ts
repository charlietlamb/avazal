import { runWhenDue } from "@avazal/db/wake";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import {
  Chunk,
  Clock,
  Duration,
  Effect,
  Fiber,
  FiberSet,
  Layer,
  Option,
  Queue,
  Schedule,
  Stream,
} from "effect";
import type { Framed } from "../harness/harness";
import type { HarnessError } from "../harness/harness-error";
import { NativeRun } from "../ports/native-run";
import { RunReplies } from "../ports/run-replies";
import { Connections } from "../repositories/connections";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { makeSessionOf } from "./run-sessions";
import { RunWake } from "./run-wake";

const LEASE = Duration.seconds(60);
const RENEW_EVERY = Duration.seconds(20);
const CLAIM_RETRY = Duration.seconds(5);
const NATIVE_RESCAN = Duration.seconds(30);
const CLAIM_LIMIT = 20;
const BATCH = 64;
const BATCH_WINDOW = "150 millis";
const REPLY_EVERY = "3 seconds";

const failed = (detail: string): RunEvent => ({
  _tag: "StateChanged",
  state: "failed",
  detail,
});

const lastCursor = (batch: Chunk.Chunk<Framed>) =>
  Chunk.reduce(batch, Option.none<string>(), (cursor, framed) =>
    Option.orElse(framed.cursor, () => cursor)
  );

export const makeRunWatcher = Effect.gen(function* () {
  const store = yield* RunStore;
  const native = yield* Effect.serviceOption(NativeRun);
  const connections = yield* Connections;
  const sessionOf = yield* makeSessionOf;
  const replies = yield* RunReplies;
  const wake = yield* RunWake;
  const owner = yield* Effect.sync(() => crypto.randomUUID());
  const fibers = yield* FiberSet.make();
  const watching = new Set<string>();

  const fail = (row: RunRow, detail: string) =>
    store.append(row, [{ event: failed(detail), key: `failed:${detail}` }]);

  const onError = (row: RunRow, error: HarnessError) =>
    error.reason === "unauthorized" || error.reason === "rejected"
      ? Effect.zipRight(
          error.reason === "unauthorized" && row.connectionId !== null
            ? connections.mark(row.connectionId, "broken")
            : Effect.void,
          Effect.zipRight(
            fail(row, error.message),
            store.release(row.id, owner, false)
          )
        )
      : Effect.logWarning("agent run stream gave up for now").pipe(
          Effect.annotateLogs({ runId: row.id, reason: error.message })
        );

  const follow = (row: RunRow, frames: Stream.Stream<Framed, HarnessError>) =>
    Effect.gen(function* () {
      const renewing = yield* store.renew(row.id, owner, LEASE).pipe(
        Effect.repeat({
          schedule: Schedule.spaced(RENEW_EVERY),
          while: (held) => held,
        }),
        Effect.fork
      );
      const dirty = yield* Queue.sliding<void>(1);
      const replying = yield* Queue.take(dirty).pipe(
        Effect.zipRight(replies.refresh(row.id)),
        Effect.zipRight(Effect.sleep(REPLY_EVERY)),
        Effect.forever,
        Effect.fork
      );
      const streaming = yield* frames.pipe(
        Stream.groupedWithin(BATCH, BATCH_WINDOW),
        Stream.mapEffect((batch) =>
          store.append(
            row,
            Chunk.toReadonlyArray(batch).flatMap(({ event, key }) =>
              event === null ? [] : [{ event, key }]
            ),
            lastCursor(batch)
          )
        ),
        Stream.tap((appended) =>
          appended.length === 0 ? Effect.void : Queue.offer(dirty, undefined)
        ),
        Stream.runDrain,
        Effect.zipRight(store.release(row.id, owner, false)),
        Effect.catchAll((error) => onError(row, error)),
        Effect.fork
      );
      yield* Fiber.await(renewing).pipe(
        Effect.zipRight(Fiber.interrupt(streaming)),
        Effect.race(Fiber.join(streaming)),
        Effect.ensuring(Fiber.interrupt(renewing)),
        Effect.ensuring(Fiber.interrupt(replying))
      );
    });

  const stopWith = (row: RunRow, detail: string) =>
    Effect.zipRight(fail(row, detail), store.release(row.id, owner, false));

  const begin = (row: RunRow) =>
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

  const watch = (row: RunRow) =>
    (row.executor === "native"
      ? Option.match(native, {
          onNone: () => store.release(row.id, owner, true),
          onSome: (runner) =>
            runner
              .step(row, owner)
              .pipe(
                Effect.flatMap((next) =>
                  next === "wait"
                    ? Effect.void
                    : store.release(row.id, owner, next === "continue")
                )
              ),
        })
      : begin(row)
    ).pipe(
      Effect.catchAllCause((cause) =>
        Effect.logError("agent run watch crashed", cause)
      ),
      Effect.zipRight(
        row.executor === "native" ? Effect.void : replies.refresh(row.id)
      ),
      Effect.ensuring(Effect.sync(() => watching.delete(row.id))),
      Effect.ensuring(wake.nudge),
      Effect.annotateLogs({ runId: row.id, harness: row.harness }),
      Effect.withSpan("RunWatcher.watch")
    );

  const claimPass = Effect.suspend(() =>
    store.claim(owner, CLAIM_LIMIT, LEASE, Option.isSome(native), [...watching])
  ).pipe(
    Effect.withSpan("RunWatcher.claim", { captureStackTrace: false }),
    Effect.flatMap((rows) =>
      Effect.forEach(
        rows,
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
    Effect.zipRight(
      Effect.suspend(() =>
        store.nextClaimable([...watching], Option.isSome(native))
      )
    ),
    Effect.flatMap(
      Option.match({
        onNone: () =>
          Option.isSome(native)
            ? Effect.succeedSome(NATIVE_RESCAN)
            : Effect.succeedNone,
        onSome: (due) =>
          untilDue(due).pipe(
            Effect.map((after) =>
              Option.some(
                Option.isSome(native)
                  ? Duration.min(after, NATIVE_RESCAN)
                  : after
              )
            )
          ),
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

export const RunWatcherLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const { tick, wake } = yield* makeRunWatcher;
    yield* Effect.forkScoped(runWhenDue(wake, tick));
  })
);
