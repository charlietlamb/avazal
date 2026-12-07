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
import type { LedgerDb } from "./ledger-db";
import { readTailPage } from "./tail-read";
import { TAIL_PAGE } from "./tail-repository";
import type { Audience } from "./visible";
import { readWatermark, TAIL_CHANNEL } from "./watermark";

const DRAIN_EVERY = Duration.seconds(30);

export const makeTail =
  (db: LedgerDb, listener: Context.Tag.Service<typeof Listener>) =>
  (audience: Audience, from: number, format: Format) =>
    Stream.unwrapScoped(
      Effect.gen(function* () {
        const wakes = yield* Queue.sliding<void>(1);
        yield* listener.listen({
          channels: [TAIL_CHANNEL],
          onNotification: (_, payload) => {
            if (payload === audience.orgId) {
              Queue.unsafeOffer(wakes, undefined);
            }
          },
          onReconnect: Queue.offer(wakes, undefined),
        });
        const cursor = yield* Ref.make(from);

        const read = { db, ...audience, limit: TAIL_PAGE, format, filter: {} };

        const pagesUpTo = (watermark: number) => (after: number) =>
          after >= watermark
            ? Effect.succeedNone
            : Effect.gen(function* () {
                const page = yield* readTailPage(read, after, watermark);
                yield* Ref.set(cursor, page.next);
                return Option.some([
                  Chunk.fromIterable(page.events),
                  page.next,
                ] as const);
              });

        const catchUp = Stream.unwrap(
          Effect.zipWith(
            readWatermark(db, audience.orgId),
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
