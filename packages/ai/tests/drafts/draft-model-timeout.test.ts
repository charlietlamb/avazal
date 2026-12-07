import { expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import {
  ConfigProvider,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Option,
  TestClock,
  TestContext,
} from "effect";
import {
  DraftModel,
  DraftModelLive,
} from "../../src/services/drafts/draft-model";

const config = Layer.setConfigProvider(
  ConfigProvider.fromMap(
    new Map([
      ["ANTHROPIC_API_KEY", "sk-test"],
      ["ANTHROPIC_API_URL", "http://anthropic.test"],
    ])
  )
);

const neverAnswers =
  (called: Deferred.Deferred<void>) =>
  (_input: RequestInfo | URL, init?: RequestInit) => {
    Deferred.unsafeDone(called, Effect.void);
    return new Promise<Response>((_resolve, reject) =>
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))
    );
  };

test("a model call that never answers fails the draft after 60 s", () =>
  Effect.gen(function* () {
    const called = yield* Deferred.make<void>();
    const model = yield* DraftModel;
    const draft = yield* Effect.fork(
      Effect.flip(model.generate({ system: "system", user: "user" })).pipe(
        Effect.provideService(
          FetchHttpClient.Fetch,
          neverAnswers(called) as typeof globalThis.fetch
        )
      )
    );
    yield* Deferred.await(called);
    yield* TestClock.adjust("59 seconds");
    expect(Option.isNone(yield* Fiber.poll(draft))).toBe(true);
    yield* TestClock.adjust("1 second");
    expect(yield* Fiber.join(draft)).toMatchObject({
      _tag: "DraftModelFailed",
      reason: "timed out after 1m",
    });
  }).pipe(
    Effect.provide(DraftModelLive.pipe(Layer.provide(config))),
    Effect.provide(TestContext.TestContext),
    Effect.runPromise
  ));
