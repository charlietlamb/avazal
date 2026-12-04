import { Effect, Option, Schema } from "effect";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";

const Cursor = Schema.Struct({ next_cursor: Schema.optional(Schema.String) });
export const sidebarCursor = { response_metadata: Schema.optional(Cursor) };

export const sidebarIds =
  <A extends { readonly response_metadata?: typeof Cursor.Type }, I>(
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
            (page) => {
              const next = page.response_metadata?.next_cursor;
              return {
                items: ids(page),
                next: next ? Option.some(next) : Option.none(),
              };
            }
          );
        },
        10
      );
      return items;
    }).pipe(Effect.catchAll(() => Effect.as(Effect.logWarning(warning), [])));
