import { afterAll, beforeAll, describe, test } from "bun:test";
import { type Effect, type Layer, ManagedRuntime } from "effect";

type Body<R> = () => Effect.Effect<unknown, unknown, R>;

export interface LiveScope<R> {
  readonly effect: (name: string, body: Body<R>) => void;
  readonly failing: (name: string, body: Body<R>) => void;
}

export const liveScope =
  <R, E>(shared: Layer.Layer<R, E>, timeout = 30_000) =>
  (name: string, register: (scope: LiveScope<R>) => void) =>
    describe(name, () => {
      const runtime = ManagedRuntime.make(shared);
      beforeAll(() => runtime.runtime(), timeout);
      afterAll(() => runtime.dispose(), timeout);
      register({
        effect: (testName, body) =>
          test(testName, () => runtime.runPromise(body()), timeout),
        failing: (testName, body) =>
          test.failing(testName, () => runtime.runPromise(body()), timeout),
      });
    });
