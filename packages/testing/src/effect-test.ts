import { afterAll, beforeAll, describe, test } from "bun:test";
import {
  Effect,
  Layer,
  ManagedRuntime,
  TestContext,
  type TestServices,
} from "effect";

const DEFAULT_TIMEOUT_MS = 30_000;

type TestBody<R> = () => Effect.Effect<unknown, unknown, R>;

interface LayerScope<R> {
  readonly effect: (name: string, body: TestBody<R>) => void;
}

const effect = (
  name: string,
  body: TestBody<TestServices.TestServices>,
  timeout = DEFAULT_TIMEOUT_MS
) =>
  test(
    name,
    () =>
      Effect.runPromise(body().pipe(Effect.provide(TestContext.TestContext))),
    timeout
  );

const layer =
  <ROut, E>(shared: Layer.Layer<ROut, E>, timeout = DEFAULT_TIMEOUT_MS) =>
  (
    name: string,
    register: (it: LayerScope<ROut | TestServices.TestServices>) => void
  ) =>
    describe(name, () => {
      const runtime = ManagedRuntime.make(
        Layer.provideMerge(shared, TestContext.TestContext)
      );
      beforeAll(() => runtime.runtime(), timeout);
      afterAll(() => runtime.dispose(), timeout);
      register({
        effect: (testName, body) =>
          test(testName, () => runtime.runPromise(body()), timeout),
      });
    });

export const it = { effect, layer };
