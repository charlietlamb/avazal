import { afterAll, expect, test } from "bun:test";
import {
  ConfigProvider,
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

const hung = Bun.serve({ port: 0, fetch: () => new Promise(() => undefined) });
afterAll(() => hung.stop(true));

const config = Layer.setConfigProvider(
  ConfigProvider.fromMap(
    new Map([
      ["ANTHROPIC_API_KEY", "sk-test"],
      ["ANTHROPIC_API_URL", hung.url.origin],
    ])
  )
);

test("a model call that never answers fails the draft after 60 s", () =>
  Effect.gen(function* () {
    const model = yield* DraftModel;
    const draft = yield* Effect.fork(
      Effect.flip(model.generate({ system: "system", user: "user" }))
    );
    yield* Effect.promise(() => Bun.sleep(50));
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
