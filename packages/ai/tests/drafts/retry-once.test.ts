import { describe, expect, test } from "bun:test";
import { Effect, Exit, Ref, Schema } from "effect";
import { DraftModel } from "../../src/services/drafts/draft-model";
import { makeDraftModelScripted } from "../../src/services/drafts/draft-model-scripted";
import { retryOnce } from "../../src/services/drafts/retry-once";

const failingTimes = (failures: number, error: string) =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    const attempt = Effect.flatMap(
      Ref.updateAndGet(calls, (n) => n + 1),
      (n) => (n <= failures ? Effect.fail(error) : Effect.succeed(n))
    );
    return { attempt, calls };
  });

describe("retryOnce", () => {
  test("a single failure is retried and the second attempt wins", async () => {
    const result = await Effect.runPromise(
      Effect.flatMap(failingTimes(1, "flaky"), ({ attempt }) =>
        retryOnce(attempt)
      )
    );
    expect(result).toBe(2);
  });

  test("two failures surface the second error after exactly two attempts", async () => {
    const { exit, calls } = await Effect.runPromise(
      Effect.gen(function* () {
        const { attempt, calls: counter } = yield* failingTimes(2, "down");
        return {
          exit: yield* Effect.exit(retryOnce(attempt)),
          calls: yield* Ref.get(counter),
        };
      })
    );
    expect(Exit.isFailure(exit)).toBe(true);
    expect(calls).toBe(2);
  });

  test("an error the predicate rejects is not retried", async () => {
    const calls = await Effect.runPromise(
      Effect.gen(function* () {
        const { attempt, calls: counter } = yield* failingTimes(1, "fatal");
        yield* Effect.exit(retryOnce(attempt, (error) => error !== "fatal"));
        return yield* Ref.get(counter);
      })
    );
    expect(calls).toBe(1);
  });
});

describe("scripted DraftModel.object", () => {
  const Reply = Schema.Struct({ body: Schema.String });

  test("decodes the scripted value with the request's schema and records the task", async () => {
    const scripted = makeDraftModelScripted(() => ({
      _tag: "Unavailable",
      reason: "unused",
    }));
    scripted.scriptObject(
      { _tag: "Object", value: { body: 7 } },
      { _tag: "Object", value: { body: "Fixed, rolling out now." } }
    );
    const reply = await Effect.runPromise(
      Effect.gen(function* () {
        const model = yield* DraftModel;
        return yield* retryOnce(
          model.object({
            task: "tracking_reply",
            name: "reply",
            prompt: { system: "s", user: "u" },
            schema: Reply,
          }),
          (error) => error._tag === "DraftMalformed"
        );
      }).pipe(Effect.provide(scripted.layer))
    );
    expect(reply.body).toBe("Fixed, rolling out now.");
    expect(scripted.objectRequests().map(({ task }) => task)).toEqual([
      "tracking_reply",
      "tracking_reply",
    ]);
  });
});
