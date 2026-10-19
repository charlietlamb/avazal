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

const runtimeScope =
  <R, E>(build: () => Layer.Layer<R, E>, timeout: number) =>
  (name: string, register: (it: LayerScope<R>) => void) =>
    describe(name, () => {
      const runtime = ManagedRuntime.make(build());
      beforeAll(() => runtime.runtime(), timeout);
      afterAll(() => runtime.dispose(), timeout);
      register({
        effect: (testName, body) =>
          test(testName, () => runtime.runPromise(body()), timeout),
      });
    });

const layer = <ROut, E>(
  shared: Layer.Layer<ROut, E>,
  timeout = DEFAULT_TIMEOUT_MS
) =>
  runtimeScope(
    () => Layer.provideMerge(shared, TestContext.TestContext),
    timeout
  );

const live = <ROut, E>(
  shared: Layer.Layer<ROut, E>,
  timeout = DEFAULT_TIMEOUT_MS
) => runtimeScope(() => shared, timeout);

export const it = { effect, layer, live };
