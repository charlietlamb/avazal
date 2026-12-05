import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { throughChannelGeneration } from "../../../store/erasure";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, selectOne, storeCall } from "../../../store/store-call";
import type { WipeJob } from "./wipe-job-repository";

const CoveredEvent = Schema.Struct({
  id: Schema.String,
  key_scope: Schema.String,
});

export const coveredEvents = (db: LedgerDb, job: WipeJob) => {
  const logicalId = `${job.source_id}:${job.key}`;
  return select(
    db,
    CoveredEvent,
    sql`select id, key_scope from ledger.events
      where org_id = ${job.org_id} and source_id = ${job.source_id}
        and (logical_id = ${logicalId} or starts_with(logical_id, ${`${logicalId}:edit:`}))`
  );
};

export const replaceBody = (
  db: LedgerDb,
  orgId: string,
  eventId: string,
  body: Uint8Array
) =>
  storeCall(() =>
    db.execute(
      sql`update ledger.events set body = ${body}, search_terms = '{}'::int4[] where org_id = ${orgId} and id = ${eventId}`
    )
  ).pipe(Effect.asVoid);

const DeliveryId = Schema.Struct({ id: Schema.String });

export const carryingDeliveries = (db: LedgerDb, job: WipeJob) =>
  select(
    db,
    DeliveryId,
    sql`select id from ledger.deliveries
      where org_id = ${job.org_id} and source_id = ${job.source_id} and message_keys @> ${textArray([job.key])}`
  );

const CarryingDelivery = Schema.Struct({
  ...DeliveryId.fields,
  key_scope: Schema.String,
  payload_id: Schema.String,
  payload: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  message_keys: Schema.Array(Schema.String),
});
export type CarryingDelivery = typeof CarryingDelivery.Type;

const readDelivery = (db: LedgerDb, job: WipeJob, deliveryId: string) =>
  selectOne(
    db,
    CarryingDelivery,
    sql`select id, key_scope, coalesce(replay_of, id) as payload_id, payload, message_keys from ledger.deliveries
      where org_id = ${job.org_id} and source_id = ${job.source_id} and id = ${deliveryId}
        and message_keys @> ${textArray([job.key])}`
  );

const replacePayload = (
  db: LedgerDb,
  job: WipeJob,
  before: CarryingDelivery,
  payload: Uint8Array | null
) =>
  storeCall(async () => {
    const result = await db.execute(sql`
      update ledger.deliveries
      set payload = ${payload}, message_keys = array_remove(message_keys, ${job.key})
      where org_id = ${job.org_id} and source_id = ${job.source_id} and id = ${before.id}
        and payload is not distinct from ${before.payload}
        and message_keys = ${textArray(before.message_keys)}`);
    return result.rowCount === 1;
  });

const KeyScopeRow = Schema.Struct({ key_scope: Schema.String });

export const scopesOf = (db: LedgerDb, job: WipeJob) => {
  const sourceScope = ledgerScope(job.org_id, job.source_id);
  const scope =
    job.scope === "channel"
      ? ledgerScope(job.org_id, job.source_id, job.key)
      : sourceScope;
  const keyScope = sql`key_scope`;
  const legacyScope = sql`${scope}::text`;
  const covered =
    job.scope === "channel"
      ? throughChannelGeneration(keyScope, legacyScope, sql`${job.generation}`)
      : sql`starts_with(${keyScope}, ${legacyScope} || ':')`;
  return select(
    db,
    KeyScopeRow,
    sql`select key_scope from (
        select key_scope from ledger.events where org_id = ${job.org_id} and source_id = ${job.source_id}
        union select key_scope from ledger.deliveries where org_id = ${job.org_id} and source_id = ${job.source_id}
        union select scope from ledger.data_keys where starts_with(scope, ${sourceScope} || ':')
        union select ${scope}
      ) scopes where key_scope = ${scope} or ${covered}`
  ).pipe(Effect.map((rows) => rows.map((row) => row.key_scope)));
};

export const clearScope = (db: LedgerDb, orgId: string, keyScope: string) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await tx.execute(
        sql`update ledger.deliveries set payload = null where org_id = ${orgId} and key_scope = ${keyScope}`
      );
      await tx.execute(
        sql`update ledger.events set search_terms = '{}'::int4[] where org_id = ${orgId} and key_scope = ${keyScope}`
      );
    })
  );

export const rewriteDelivery = (
  db: LedgerDb,
  job: WipeJob,
  id: string,
  rewrite: (delivery: CarryingDelivery) => Effect.Effect<Uint8Array | null>
) =>
  Effect.gen(function* () {
    const before = yield* readDelivery(db, job, id);
    if (Option.isNone(before)) {
      return true;
    }
    const payload = yield* rewrite(before.value);
    return yield* replacePayload(db, job, before.value, payload);
  }).pipe(Effect.repeat({ while: (replaced) => !replaced }), Effect.asVoid);
