import { Chunk, Effect, HashSet, Option, Stream } from "effect";

interface Paged {
  readonly next: Option.Option<string>;
}

interface PageState {
  readonly cursor: Option.Option<string>;
  readonly seen: HashSet.HashSet<string>;
}

export const slackPages = <P extends Paged, E, R>(
  start: Option.Option<string>,
  fetch: (cursor: Option.Option<string>) => Effect.Effect<P, E, R>
): Stream.Stream<P, E, R> =>
  Stream.paginateEffect<PageState, P, E, R>(
    { cursor: start, seen: HashSet.fromIterable(Option.toArray(start)) },
    ({ cursor, seen }) =>
      Effect.map(fetch(cursor), (page) => {
        const next = Option.filter(
          page.next,
          (candidate) => !HashSet.has(seen, candidate)
        );
        return [
          { ...page, next },
          Option.map(next, (candidate) => ({
            cursor: Option.some(candidate),
            seen: HashSet.add(seen, candidate),
          })),
        ] as const;
      })
  );

export const collectPages = <A, E, R>(
  start: Option.Option<string>,
  fetch: (
    cursor: Option.Option<string>
  ) => Effect.Effect<{ readonly items: readonly A[] } & Paged, E, R>,
  maxPages: number
) =>
  slackPages(start, fetch).pipe(
    Stream.take(maxPages),
    Stream.runCollect,
    Effect.map((chunk) => {
      const pages = Chunk.toReadonlyArray(chunk);
      return {
        items: pages.flatMap((page) => page.items),
        complete: pages.at(-1)?.next._tag === "None",
      };
    })
  );
