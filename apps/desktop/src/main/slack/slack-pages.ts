import { Chunk, Effect, Option, Stream } from "effect";

export interface SlackPage<A> {
  readonly items: readonly A[];
  readonly next: string;
}

export const collectPages = <A, E, R>(
  start: string,
  fetch: (cursor: string) => Effect.Effect<SlackPage<A>, E, R>,
  maxPages: number
) =>
  Stream.paginateEffect(start, (cursor) =>
    Effect.map(
      fetch(cursor),
      (page) =>
        [
          page,
          page.next === "" ? Option.none() : Option.some(page.next),
        ] as const
    )
  ).pipe(
    Stream.take(maxPages),
    Stream.runCollect,
    Effect.map((chunk) => {
      const pages = Chunk.toReadonlyArray(chunk);
      return {
        items: pages.flatMap((page) => page.items),
        complete: pages.at(-1)?.next === "",
      };
    })
  );
