import { Effect, FiberRef } from "effect";

export const backgroundReads = FiberRef.unsafeMake(false);

export const inBackground = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.locally(effect, backgroundReads, true);
