import { Effect } from "effect";

export const eachLimit = <A>(
  items: readonly A[],
  concurrency: number,
  run: (item: A) => Promise<unknown>
) =>
  Effect.runPromise(
    Effect.forEach(
      items,
      (item) => Effect.promise(() => run(item).catch(() => undefined)),
      { concurrency, discard: true }
    )
  );
