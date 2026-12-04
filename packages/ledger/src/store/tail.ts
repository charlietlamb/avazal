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
            : Effect.gen(function* () {
                const page = yield* tailPage(db, orgId, after, watermark);
                const next =
                  page.length === TAIL_PAGE
                    ? (page.at(-1)?.seq ?? watermark)
                    : watermark;
                const opened = yield* openEvents(page, format);
                yield* Ref.set(cursor, next);
                return Option.some([
                  Chunk.fromIterable(opened.map(({ event }) => event)),
                  next,
                ] as const);
              });

        const catchUp = Stream.unwrap(
          Effect.zipWith(
            readWatermark(db, orgId),
            Ref.get(cursor),
            (watermark, after) =>
              Stream.unfoldChunkEffect(after, pagesUpTo(watermark))
          )
        );

        return Stream.merge(
          Stream.tick(DRAIN_EVERY),
          Stream.fromQueue(wakes)
        ).pipe(Stream.flatMap(() => catchUp));
      })
    );
