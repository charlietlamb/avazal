import { Effect } from "effect";
import { JevError } from "./jev";

const MODEL_ATTEMPTS = 3;

const isJevError = (error: unknown): error is JevError =>
  error instanceof JevError;

export const attemptOrFallback =
  <B, E2, R2>(
    attempt: number,
    fallback: (reason: string) => Effect.Effect<B, E2, R2>
  ) =>
  <A, E, R>(self: Effect.Effect<A, E, R>) =>
    Effect.catchIf(self, isJevError, (error) =>
      attempt < MODEL_ATTEMPTS ? Effect.fail(error) : fallback(error.reason)
    );
