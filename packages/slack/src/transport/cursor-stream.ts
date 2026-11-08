import { Effect, HashSet, Option, Stream } from "effect";

interface CursorPage {
  readonly response_metadata?:
    | { readonly next_cursor?: string | undefined }
    | undefined;
}

interface PageState {
  readonly cursor: Option.Option<string>;
  readonly seen: HashSet.HashSet<string>;
}

export interface CursorWalk<P, E, R, E2> {
  readonly fetch: (cursor: Option.Option<string>) => Effect.Effect<P, E, R>;
  readonly next: (page: P) => Option.Option<string>;
  readonly onRepeat: (page: P) => Effect.Effect<P, E2>;
  readonly start: Option.Option<string>;
}

export const nextCursor = (page: CursorPage) =>
  Option.fromNullable(page.response_metadata?.next_cursor?.trim()).pipe(
    Option.filter((cursor) => cursor.length > 0)
  );

export const cursorStream = <P, E, R, E2 = never>(
  walk: CursorWalk<P, E, R, E2>
): Stream.Stream<P, E | E2, R> =>
  Stream.paginateEffect<PageState, P, E | E2, R>(
    {
      cursor: walk.start,
      seen: HashSet.fromIterable(Option.toArray(walk.start)),
    },
    ({ cursor, seen }) =>
      Effect.flatMap(walk.fetch(cursor), (page) =>
        Option.match(walk.next(page), {
          onNone: () => Effect.succeed([page, Option.none()] as const),
          onSome: (next) =>
            HashSet.has(seen, next)
              ? Effect.map(
                  walk.onRepeat(page),
                  (last) => [last, Option.none<PageState>()] as const
                )
              : Effect.succeed([
                  page,
                  Option.some({
                    cursor: Option.some(next),
                    seen: HashSet.add(seen, next),
                  }),
                ] as const),
        })
      )
  );
