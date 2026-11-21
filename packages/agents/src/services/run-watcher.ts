import { runWhenDue } from "@avazal/db/wake";
import { isMirrored } from "@avazal/schema/agents/runs/catalog";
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
import { RunReplies } from "../ports/run-replies";
import { HarnessKeys } from "../repositories/harness-keys";
import { harnessOf, type RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { RunWake } from "./run-wake";

const LEASE = Duration.seconds(60);
const RENEW_EVERY = Duration.seconds(20);
const CLAIM_RETRY = Duration.seconds(5);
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
  const keys = yield* HarnessKeys;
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
          error.reason === "unauthorized" && row.credentialId !== null
            ? keys.mark(row.credentialId, "broken")
            : Effect.void,
          Effect.zipRight(
            fail(row, error.message),
            store.release(row.id, owner, false)
          )
        )
      : Effect.logWarning("agent run stream gave up for now").pipe(
          Effect.annotateLogs({ runId: row.id, reason: error.message })
        );

  const follow = (row: RunRow, externalId: string) =>
    Effect.gen(function* () {
      const opened = yield* keys.open(
        row.organizationId,
        row.credentialId ?? ""
      );
      if (Option.isNone(opened)) {
        yield* fail(row, "The agent key for this run was removed.");
        return yield* store.release(row.id, owner, false);
      }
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
      const streaming = yield* opened.value.client
        .events(externalId, Option.fromNullable(row.cursor))
        .pipe(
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

  const begin = (row: RunRow) => {
    if (isMirrored(harnessOf(row), row.credentialId)) {
      return store.release(row.id, owner, false);
    }
    return row.externalId === null
      ? fail(row, "The agent never accepted this run.").pipe(
          Effect.zipRight(store.release(row.id, owner, false))
        )
      : follow(row, row.externalId);
  };

  const watch = (row: RunRow) =>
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

export const RunWatcherLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const { tick, wake } = yield* makeRunWatcher;
    yield* Effect.forkScoped(runWhenDue(wake, tick));
  })
);
