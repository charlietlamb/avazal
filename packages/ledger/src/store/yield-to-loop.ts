import { Effect } from "effect";

export const yieldToLoop = Effect.async<void>((resume) => {
  const pending = setImmediate(() => resume(Effect.void));
  return Effect.sync(() => clearImmediate(pending));
});
