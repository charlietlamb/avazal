import { HttpApiBuilder } from "@effect/platform";
import { DateTime, Effect, Either, Encoding, Option, Schema } from "effect";
import { IntakeStore } from "../../intake/store/intake-store";
import { CursorRejected } from "../../schema/errors";
import { Position } from "../../store/cursor";
import { writer } from "../caller";
import { SourcesApi } from "./sources-api";
import { notFound } from "./sources-handlers";

const PositionJson = Schema.parseJson(Position);

const openCursor = (cursor: string | undefined) =>
  cursor === undefined
    ? Effect.succeedNone
    : Encoding.decodeBase64UrlString(cursor).pipe(
        Either.flatMap(Schema.decodeUnknownEither(PositionJson)),
        Either.match({
          onLeft: () =>
            Effect.fail(
              new CursorRejected({ hint: "Start again without the cursor" })
            ),
          onRight: Effect.succeedSome,
        })
      );

const closeCursor = (position: Position) =>
  Encoding.encodeBase64Url(Schema.encodeSync(PositionJson)(position));

export const DeliveriesLive = HttpApiBuilder.group(
  SourcesApi,
  "deliveries",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      return handlers.handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const caller = yield* writer;
          const after = yield* openCursor(payload.cursor);
          const page = yield* store.deliveries(caller.orgId, payload.sourceId, {
            after,
            limit: payload.limit,
          });
          if (Option.isNone(page)) {
            return yield* notFound;
          }
          return {
            items: page.value.items.map((delivery) => ({
              id: delivery.id,
              state: delivery.state,
              reason: delivery.reason,
              eventIds: delivery.eventIds,
              receivedAt: DateTime.unsafeMake(delivery.receivedMicros / 1000),
            })),
            nextCursor: Option.getOrNull(
              Option.map(page.value.next, closeCursor)
            ),
          };
        })
      );
    })
);
