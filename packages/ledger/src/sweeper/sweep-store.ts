import type { BacklogStoreShape } from "@avazal/triggers/backlog/backlog-store";
import { Clock, Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { LedgerDb } from "../store/ledger-db";
import { storeCall } from "../store/store-call";
import type { SweepJob, SweepTable } from "./sweep-job";
import { deadLetter, stuckOrgs } from "./sweep-repository";

export const makeSweepStore = (
  db: LedgerDb,
  table: SweepTable,
  maxAttempts: number
): BacklogStoreShape<SweepJob, StoreUnavailable> => ({
  queued: () => Effect.void,
  unqueued: (window, limit) =>
    Effect.gen(function* () {
      const now = new Date(yield* Clock.currentTimeMillis);
      const dead = yield* storeCall(() =>
        deadLetter(db, table, now, maxAttempts)
      );
      if (dead.length > 0) {
        yield* Effect.logWarning("rows dead-lettered").pipe(
          Effect.annotateLogs({ count: dead.length })
        );
      }
      const orgs = yield* storeCall(() =>
        stuckOrgs(db, table, window.to, limit, now, maxAttempts)
      );
      return orgs.map((orgId): SweepJob => ({ orgId, table }));
    }).pipe(
      Effect.annotateLogs({ table }),
      Effect.withSpan("SweepStore.unqueued")
    ),
});
