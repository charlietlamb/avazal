import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Deferred, Effect, Logger, LogLevel, Option, Ref } from "effect";
import { makeImportQueue } from "./import-queue";
import { FOCUS, HOT, ImportTask } from "./import-task";

const history = ImportTask.History({
  workspaceId: "chws_1",
  conversationId: ExternalId.make("C1"),
});

describe("import queue", () => {
  test("a focus job does not free the key of a queued background job", async () => {
    const offered = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const queue = yield* makeImportQueue({ urgent: 1, background: 0 });
          const first = yield* queue.offer({
            task: history,
            rank: HOT,
            background: true,
          });
          const done = yield* Deferred.make<void>();
          yield* queue.offer({
            task: history,
            rank: FOCUS,
            background: false,
            done,
          });
          yield* queue.start((job) =>
            Option.match(job.done, {
              onNone: () => Effect.void,
              onSome: (deferred) => Deferred.succeed(deferred, undefined),
            })
          );
          yield* Deferred.await(done);
          const again = yield* queue.offer({
            task: history,
            rank: HOT,
            background: true,
          });
          return [first, again];
        })
      )
    );
    expect(offered).toEqual([true, false]);
  });

  test("history and thread jobs for one conversation queue independently", async () => {
    const offered = await Effect.runPromise(
      Effect.gen(function* () {
        const queue = yield* makeImportQueue({ urgent: 0, background: 0 });
        const thread = ImportTask.Thread({
          workspaceId: "chws_1",
          conversationId: ExternalId.make("C1"),
          rootId: "1.1",
          cursor: Option.none(),
        });
        return yield* Effect.forEach([history, thread, history], (task) =>
          queue.offer({ task, rank: HOT, background: false })
        );
      })
    );
    expect(offered).toEqual([true, true, false]);
  });

  test("a lane keeps working after a job dies", async () => {
    const runs = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const queue = yield* makeImportQueue({ urgent: 1, background: 0 });
          const count = yield* Ref.make(0);
          const second = yield* Deferred.make<void>();
          yield* queue.offer({ task: history, rank: HOT, background: false });
          yield* queue.offer({
            task: ImportTask.History({
              workspaceId: "chws_1",
              conversationId: ExternalId.make("C2"),
            }),
            rank: HOT,
            background: false,
            done: second,
          });
          yield* queue.start((job) =>
            Effect.flatMap(
              Ref.updateAndGet(count, (n) => n + 1),
              (n) =>
                n === 1
                  ? Effect.die("boom")
                  : Option.match(job.done, {
                      onNone: () => Effect.void,
                      onSome: (deferred) =>
                        Deferred.succeed(deferred, undefined),
                    })
            )
          );
          yield* Deferred.await(second);
          yield* queue.idle;
          return yield* Ref.get(count);
        })
      ).pipe(Logger.withMinimumLogLevel(LogLevel.None))
    );
    expect(runs).toBe(2);
  });
});
