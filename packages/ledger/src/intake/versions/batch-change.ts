import { sql } from "drizzle-orm";
import { Clock, Data, Effect, Option, Schema } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { RejectReason } from "../../schema/events-write";
import { Text } from "../../schema/text";
import { writeEvents } from "../../store/append-repository";
import { AppendItem } from "../../store/append-request";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { prepareEvent } from "../../store/prepare-event";
import { searchKeys } from "../../store/search-keys";
import { rowsOf, selectOne, unavailable } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";
import {
  backedByActive,
  backedByBatch,
  batchQuarantined,
} from "./batch-backing";
import { batchControlType } from "./batch-control";
import { type Swap, swapVersions } from "./swap-versions";

class BatchNotFound extends Schema.TaggedError<BatchNotFound>()(
  "BatchNotFound",
  { batchId: Text(96) }
) {}

class BatchNotQuarantined extends Schema.TaggedError<BatchNotQuarantined>()(
  "BatchNotQuarantined",
  { batchId: Text(96) }
) {}

type BatchAction = "quarantined" | "reactivated";

class BatchEventRejected extends Data.TaggedError("BatchEventRejected")<{
  readonly action: BatchAction;
  readonly batchId: string;
  readonly reason: RejectReason;
}> {}

const Dropped = Schema.Struct({ logicalId: Schema.String });
const Restored = Schema.Struct({ logicalId: Schema.String, id: Schema.String });

const dropUnbacked = async (tx: LedgerTx, orgId: string, batchId: string) => {
  const { rows } = await tx.execute(sql`
    select c.logical_id as "logicalId" from ledger.current_versions c
    where c.org_id = ${orgId} and c.until_seq is null
      and ${backedByBatch(batchId)} and not ${backedByActive}`);
  const dropped = rowsOf(Dropped)(rows).map(({ logicalId }) => logicalId);
  if (dropped.length > 0) {
    await tx.execute(sql`
      update ledger.deliveries d set state = 'pending', attempts = 0, reason = null, lease_until = null, lease_token = null
      where d.org_id = ${orgId} and d.state = 'held' and d.batch_id is null
        and exists (
          select 1 from ledger.delivery_events de
          where de.org_id = d.org_id and de.delivery_id = d.id and de.logical_id = any(${textArray(dropped)}))`);
  }
  return dropped.map(
    (logicalId): Swap => ({ logicalId, eventId: null, change: "quarantine" })
  );
};

const restorable = async (tx: LedgerTx, orgId: string, batchId: string) => {
  const { rows } = await tx.execute(sql`
    select distinct on (e.logical_id) e.logical_id as "logicalId", e.id from ledger.events e
    where e.org_id = ${orgId}
      and exists (
        select 1 from ledger.version_backing b
        join ledger.deliveries d on d.org_id = b.org_id and d.id = b.delivery_id
        where b.org_id = e.org_id and b.event_id = e.id and d.batch_id = ${batchId})
      and not exists (
        select 1 from ledger.current_versions c
        where c.org_id = e.org_id and c.logical_id = e.logical_id and c.until_seq is null)
    order by e.logical_id, e.seq desc`);
  return rowsOf(Restored)(rows).map(
    ({ logicalId, id }): Swap => ({
      logicalId,
      eventId: id,
      change: "reactivate",
    })
  );
};

const batchItem = (
  sourceId: string,
  batchId: string,
  action: BatchAction,
  at: number
) =>
  Schema.decodeUnknown(AppendItem)({
    logicalId: `${sourceId}:batch:${batchId}:${action}:${at}`,
    refTier: "asserted",
    basis: "batch",
    event: {
      type: batchControlType(action),
      subject: `batch:${batchId}`,
      title: `Batch ${batchId} ${action}`,
      refs: [],
    },
  }).pipe(Effect.orDie);

const changeBatch = (
  db: LedgerDb,
  orgId: string,
  batchId: string,
  action: BatchAction,
  plan: (tx: LedgerTx) => Promise<readonly Swap[]>
) =>
  Effect.gen(function* () {
    const batch = yield* selectOne(
      db,
      Schema.Struct({ sourceId: Schema.String, quarantined: Schema.Boolean }),
      sql`select b.source_id as "sourceId", ${batchQuarantined(sql`b.org_id`, sql`b.source_id`, sql`b.id`)} as quarantined
        from ledger.batches b where b.org_id = ${orgId} and b.id = ${batchId}`
    ).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.fail(new BatchNotFound({ batchId })),
          onSome: Effect.succeed,
        })
      )
    );
    if (action === "reactivated" && !batch.quarantined) {
      return yield* new BatchNotQuarantined({ batchId });
    }
    const at = yield* Clock.currentTimeMillis;
    const item = yield* batchItem(batch.sourceId, batchId, action, at);
    const keys = yield* searchKeys(orgId);
    const event = yield* prepareEvent(
      orgId,
      batch.sourceId,
      item,
      new Date(at),
      keys
    );
    yield* Effect.tryPromise(() =>
      seqWrite(db, orgId, async (tx, floor) => {
        const written = await writeEvents(
          tx,
          floor,
          orgId,
          batch.sourceId,
          "live",
          [event]
        );
        const [outcome] = written.result.outcomes;
        if (outcome?._tag === "rejected") {
          throw new BatchEventRejected({
            action,
            batchId,
            reason: outcome.reason,
          });
        }
        const swaps = await plan(tx);
        const swapped =
          swaps.length > 0 ? await swapVersions(tx, orgId, swaps) : 0;
        return { seq: Math.max(written.seq, swapped), result: undefined };
      })
    ).pipe(
      Effect.catchAll(
        (
          failure
        ): Effect.Effect<never, BatchEventRejected | StoreUnavailable> =>
          failure.error instanceof BatchEventRejected
            ? Effect.fail(failure.error)
            : unavailable(Effect.fail(failure))
      )
    );
  });

export const quarantineBatch = (db: LedgerDb, orgId: string, batchId: string) =>
  changeBatch(db, orgId, batchId, "quarantined", (tx) =>
    dropUnbacked(tx, orgId, batchId)
  );

export const reactivateBatch = (db: LedgerDb, orgId: string, batchId: string) =>
  changeBatch(db, orgId, batchId, "reactivated", (tx) =>
    restorable(tx, orgId, batchId)
  );
