import { Cause, type Effect, Exit, Runtime } from "effect";

export const runUnwrapped = async <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  runtime: Runtime.Runtime<R>
): Promise<A> => {
  const exit = await Runtime.runPromiseExit(runtime)(effect);
  if (Exit.isFailure(exit)) {
    throw Cause.squash(exit.cause);
  }
  return exit.value;
};
