import { Effect, Option, Schema } from "effect";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";

export const sidebarCursor = {
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
};

type CursorPage = typeof sidebarCursor.response_metadata.Type;

export const readSidebarIds = <
  A extends { readonly response_metadata?: CursorPage },
  I,
>(
  teamId: string,
  method: string,
  schema: Schema.Schema<A, I>,
  ids: (page: A) => readonly string[],
  warning: string
) =>
  Effect.flatMap(SlackWeb, (web) =>
    collectPages(
      Option.none(),
      (cursor) =>
        web
          .call(
            teamId,
            method,
            {
              limit: "1000",
              cursor: Option.getOrElse(cursor, () => ""),
            },
            schema
          )
          .pipe(
            Effect.map((page) => ({
              items: ids(page),
              next: Option.fromNullable(
                page.response_metadata?.next_cursor
              ).pipe(Option.filter((next) => next !== "")),
            }))
          ),
      10
    )
  ).pipe(
    Effect.map(({ items }) => items),
    Effect.tapError(() => Effect.logWarning(warning)),
    Effect.orElseSucceed((): readonly string[] => [])
  );
