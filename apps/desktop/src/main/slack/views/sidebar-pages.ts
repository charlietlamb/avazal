import { Effect, Option, Schema } from "effect";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";

export const sidebarCursor = {
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
};

export const sidebarIds =
  <A extends Schema.Struct.Type<typeof sidebarCursor>, I>(
    method: string,
    schema: Schema.Schema<A, I>,
    ids: (page: A) => readonly string[],
    warning: string
  ) =>
  (teamId: string) =>
    Effect.flatMap(SlackWeb, (web) =>
      collectPages(
        Option.none(),
        (cursor) =>
          Effect.map(
            web.call(
              teamId,
              method,
              { limit: "1000", cursor: Option.getOrElse(cursor, () => "") },
              schema
            ),
            (page) => ({
              items: ids(page),
              next: Option.filter(
                Option.fromNullable(page.response_metadata?.next_cursor),
                (next) => next !== ""
              ),
            })
          ),
        10
      )
    ).pipe(
      Effect.map(({ items }) => items),
      Effect.catchAll(() => Effect.as(Effect.logWarning(warning), []))
    );
