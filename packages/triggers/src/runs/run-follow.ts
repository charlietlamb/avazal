import type { Framed } from "@avazal/harnesses/harness";
import type { HarnessError } from "@avazal/harnesses/harness-error";
import type { HarnessEvent } from "@avazal/harnesses/schema/harness-event";
import {
  Chunk,
  Duration,
  Effect,
  Fiber,
  Option,
  Queue,
  Schedule,
  Stream,
} from "effect";
import { RunConnections } from "./run-connections";
import { RunReplies } from "./run-replies";
import type { WatchedRun } from "./watched-run";
import { WatchedRuns } from "./watched-runs";

export const LEASE = Duration.seconds(60);
const RENEW_EVERY = Duration.seconds(20);
const BATCH = 64;
const BATCH_WINDOW = "150 millis";
const REPLY_EVERY = "3 seconds";

const failed = (detail: string): HarnessEvent => ({
  _tag: "StateChanged",
  state: "failed",
  detail,
});

const lastCursor = (batch: Chunk.Chunk<Framed>) =>
  Chunk.reduce(batch, Option.none<string>(), (cursor, framed) =>
    Option.orElse(framed.cursor, () => cursor)
  );

export const makeFollow = Effect.fn("RunWatcher.makeFollow")(function* (
  owner: string
) {
  const store = yield* WatchedRuns;
  const connections = yield* RunConnections;
  const replies = yield* RunReplies;

  const fail = (row: WatchedRun, detail: string) =>
    store.append(row, [{ event: failed(detail), key: `failed:${detail}` }]);

  const onError = (row: WatchedRun, error: HarnessError) =>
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

  const follow = (
    row: WatchedRun,
    frames: Stream.Stream<Framed, HarnessError>
  ) =>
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

  return { fail, follow };
});
