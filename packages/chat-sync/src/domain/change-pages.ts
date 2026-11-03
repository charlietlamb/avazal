import { Effect, Option, Stream } from "effect";

export const changePages = <
  P extends { readonly next: Option.Option<string> },
  E,
>(
  fetch: (cursor: Option.Option<string>) => Effect.Effect<P, E>
): Stream.Stream<P, E> =>
  Stream.paginateEffect(Option.none<string>(), (cursor) =>
    fetch(cursor).pipe(
      Effect.map((page) => [page, Option.map(page.next, Option.some)] as const)
    )
  );
