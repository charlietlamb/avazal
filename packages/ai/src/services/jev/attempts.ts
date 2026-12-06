import { JevError } from "@avazal/jev/jev";
import { Effect } from "effect";

const MODEL_ATTEMPTS = 3;

const isJevError = (error: unknown): error is JevError =>
  error instanceof JevError;

export const attemptOrFallback =
  <B, E2, R2>(
    attempt: number,
    fallback: (reason: string) => Effect.Effect<B, E2, R2>
  ) =>
  <A, E, R>(
    self: Effect.Effect<A, E, R>
  ): Effect.Effect<A | B, E | E2, R | R2> =>
    Effect.catchAll(
      self,
      (error): Effect.Effect<B, E | E2, R2> =>
        isJevError(error) && attempt >= MODEL_ATTEMPTS
          ? fallback(error.reason)
          : Effect.fail(error)
    );
