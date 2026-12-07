import type { Listener } from "@avazal/db-client/listener";
import { type Context, Deferred, Duration, Effect } from "effect";
import type { LedgerDb } from "./ledger-db";
import { readWatermark, TAIL_CHANNEL } from "./watermark";

const SETTLE = Duration.millis(150);

export const makeWatch =
  (db: LedgerDb, listener: Context.Tag.Service<typeof Listener>) =>
  (orgId: string, afterSeq: number, waitMs: number) =>
    Effect.scoped(
      Effect.gen(function* () {
        const woke = yield* Deferred.make<void>();
        yield* listener.listen({
          channels: [TAIL_CHANNEL],
          onNotification: (_, payload) => {
            if (payload === orgId) {
              Deferred.unsafeDone(woke, Effect.void);
            }
          },
          onReconnect: Deferred.succeed(woke, undefined),
        });
        const seq = yield* readWatermark(db, orgId);
        if (seq > afterSeq || waitMs === 0) {
          return seq;
        }
        const notified = yield* Deferred.await(woke).pipe(
          Effect.timeoutOption(Duration.millis(waitMs))
        );
        if (notified._tag === "Some") {
          yield* Effect.sleep(SETTLE);
        }
        return yield* readWatermark(db, orgId);
      })
    );
