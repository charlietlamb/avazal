import { Transient } from "@avazal/google-sync/errors";
import { Effect, Option, Stream } from "effect";

interface CursorPage {
  readonly response_metadata?:
    | { readonly next_cursor?: string | undefined }
    | undefined;
}

interface PageState {
  readonly cursor: string | undefined;
  readonly seen: ReadonlySet<string>;
}

export const nextCursor = (page: CursorPage) =>
  Option.fromNullable(page.response_metadata?.next_cursor?.trim()).pipe(
    Option.filter((cursor) => cursor.length > 0)
  );

export const cursorPages = <A extends CursorPage, E>(
  fetch: (cursor: string | undefined) => Effect.Effect<A, E>
): Stream.Stream<A, E | Transient> =>
  Stream.paginateEffect<PageState, A, E | Transient, never>(
    { cursor: undefined, seen: new Set() },
    ({ cursor, seen }) =>
      Effect.flatMap(fetch(cursor), (page) => {
        const next = nextCursor(page);
        if (Option.isNone(next)) {
          return Effect.succeed([page, Option.none()] as const);
        }
        if (seen.has(next.value)) {
          return new Transient({ reason: "Slack repeated a page cursor" });
        }
        return Effect.succeed([
          page,
          Option.some({
            cursor: next.value,
            seen: new Set([...seen, next.value]),
          }),
        ] as const);
      })
  );
