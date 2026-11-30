import { Array as Arr, Duration, Effect } from "effect";

const SLICE = 100;

export const inSlices = <A, B>(
  items: readonly A[],
  run: (slice: readonly A[]) => readonly B[]
): Effect.Effect<B[]> =>
  Effect.forEach(Arr.chunksOf(items, SLICE), (slice, index) =>
    Effect.zipRight(
      index === 0 ? Effect.void : Effect.sleep(Duration.zero),
      Effect.sync(() => run(slice))
    )
  ).pipe(Effect.map(Arr.flatten));
