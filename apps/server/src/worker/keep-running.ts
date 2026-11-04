import { Cause, Effect, LogLevel } from "effect";

export const keepRunning =
  (message: string, level: LogLevel.LogLevel = LogLevel.Warning) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.catchAllCause((cause) =>
        Cause.isInterruptedOnly(cause)
          ? Effect.failCause(cause)
          : Effect.logWithLevel(level, message, cause)
      )
    );
