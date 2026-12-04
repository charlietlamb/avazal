import type { Listener } from "@avazal/db-client/listener";
import {
  Chunk,
  type Context,
  Duration,
  Effect,
  Option,
  Queue,
  Ref,
  Stream,
} from "effect";
import type { Format } from "../schema/ledger-event";
import { openEvents } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import { TAIL_PAGE, tailPage } from "./tail-repository";
import { readWatermark, TAIL_CHANNEL } from "./watermark";

const DRAIN_EVERY = Duration.seconds(30);

export const makeTail =
  (db: LedgerDb, listener: Context.Tag.Service<typeof Listener>) =>
  (orgId: string, from: number, format: Format) =>
    Stream.unwrapScoped(
      Effect.gen(function* () {
        const wakes = yield* Queue.sliding<void>(1);
        yield* listener.listen({
          channels: [TAIL_CHANNEL],
          onNotification: (_, payload) => {
            if (payload === orgId) {
              Queue.unsafeOffer(wakes, undefined);
            }
          },
          onReconnect: Queue.offer(wakes, undefined),
        });
        const cursor = yield* Ref.make(from);

        const pagesUpTo = (watermark: number) => (after: number) =>
          after >= watermark
            ? Effect.succeedNone
            : Effect.map(tailPage(db, orgId, after, watermark), (page) =>
                Option.some([
                  Chunk.unsafeFromArray(page),
                  page.length === TAIL_PAGE
                    ? (page.at(-1)?.seq ?? watermark)
                    : watermark,
                ] as const)
              );

        const catchUp = Effect.gen(function* () {
          const watermark = yield* readWatermark(db, orgId);
          const after = yield* Ref.get(cursor);
          const rows = yield* Stream.runCollect(
            Stream.unfoldChunkEffect(after, pagesUpTo(watermark))
          );
          yield* Ref.set(cursor, Math.max(after, watermark));
          return yield* openEvents(Chunk.toReadonlyArray(rows), format);
        });

        return Stream.make(undefined).pipe(
          Stream.concat(
            Stream.merge(Stream.fromQueue(wakes), Stream.tick(DRAIN_EVERY))
          ),
          Stream.mapEffect(() => catchUp),
          Stream.flattenIterables,
          Stream.map(({ event }) => event)
        );
      })
    );
