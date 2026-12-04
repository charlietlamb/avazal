import { Effect, Option, Schema } from "effect";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";

const CursorPage = Schema.Struct({
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
});

export const sidebarCursor = CursorPage.fields;

export const sidebarIds =
  <A extends typeof CursorPage.Type, I>(
    method: string,
    schema: Schema.Schema<A, I>,
    ids: (page: A) => readonly string[],
    warning: string
  ) =>
  (teamId: string) =>
    Effect.gen(function* () {
      const web = yield* SlackWeb;
      const { items } = yield* collectPages(
        Option.none(),
        (cursor) => {
          const params = {
            limit: "1000",
            cursor: Option.getOrElse(cursor, () => ""),
          };
          return Effect.map(
            web.call(teamId, method, params, schema),
            (page) => ({
              items: ids(page),
              next: Option.liftPredicate(Boolean)(
                page.response_metadata?.next_cursor ?? ""
              ),
            })
          );
        },
        10
      );
      return items;
    }).pipe(
      Effect.tapError(() => Effect.logWarning(warning)),
      Effect.orElseSucceed((): readonly string[] => [])
    );
