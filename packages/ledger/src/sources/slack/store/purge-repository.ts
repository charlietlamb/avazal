import { sql } from "drizzle-orm";
import { type Exit, Option, Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import { coversMessage } from "../../../store/erasure";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf, select, storeCall } from "../../../store/store-call";
import { NEXT_SEQ, takenSeq } from "../../../store/visibility-seq";
import { seqWrite } from "../../../store/watermark";
import { lockTarget } from "./channel-repository";
import { Stamp } from "./install-repository";

const tombstone = async (
  tx: LedgerTx,
  erased: {
    readonly at: Date;
    readonly generation: number;
    readonly key: string;
    readonly orgId: string;
    readonly scope: "message" | "channel" | "source";
    readonly sourceId: string;
  }
) => {
  const { rows } = await tx.execute(sql`
    insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at, seq)
    values (${erased.orgId}, ${erased.scope}, ${erased.key}, ${erased.generation}, ${erased.sourceId}, ${erased.at}, ${NEXT_SEQ})
    on conflict do nothing
    returning seq::text as seq`);
  await tx.execute(sql`
    insert into ledger.wipe_jobs (org_id, scope, key, generation, created_at)
    values (${erased.orgId}, ${erased.scope}, ${erased.key}, ${erased.generation}, ${erased.at})
    on conflict do nothing`);
  return takenSeq(rows);
};

const unchanged = <A>(result: A) => ({ seq: 0, result });

const sourceGeneration = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string
) => {
  const { rows } = await tx.execute(
    sql`select generation from ledger.sources where org_id = ${orgId} and id = ${sourceId}`
  );
  return rowsOf(Schema.Struct({ generation: Schema.Number }))(rows)[0]
    ?.generation;
};

export const eraseMessage = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string,
  key: string,
  at: Date
) =>
  storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      const generation =
        (await lockTarget(tx, orgId, sourceId, channelId)) ??
        (await sourceGeneration(tx, orgId, sourceId));
      if (generation === undefined) {
        return unchanged(undefined);
      }
      const seq = await tombstone(tx, {
        orgId,
        sourceId,
        scope: "message",
        key,
        generation,
        at,
      });
      return { seq, result: undefined };
    })
  );

export const shredChannel = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string,
  at: Date
) =>
  storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      const generation = await lockTarget(tx, orgId, sourceId, channelId);
      if (generation === undefined) {
        return unchanged(undefined);
      }
      const seq = await tombstone(tx, {
        orgId,
        sourceId,
        scope: "channel",
        key: channelId,
        generation,
        at,
      });
      await tx.execute(
        sql`update ledger.source_targets set generation = ${generation + 1}, state = 'stopped' where org_id = ${orgId} and source_id = ${sourceId} and target = ${channelId}`
      );
      await tx.execute(
        sql`update ledger.slack_channels set pause_reason = 'shredded' where org_id = ${orgId} and source_id = ${sourceId} and channel_id = ${channelId}`
      );
      return { seq, result: undefined };
    })
  );

const lockSource = (tx: LedgerTx, orgId: string, sourceId: string) =>
  tx.execute(
    sql`select 1 from ledger.sources where org_id = ${orgId} and id = ${sourceId} for update`
  );

const eraseLockedSource = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  at: Date
) => {
  const generation = await sourceGeneration(tx, orgId, sourceId);
  if (generation === undefined) {
    return 0;
  }
  const seq = await tombstone(tx, {
    orgId,
    sourceId,
    scope: "source",
    key: sourceId,
    generation,
    at,
  });
  await tx.execute(
    sql`update ledger.sources set enabled = false, generation = ${generation + 1} where org_id = ${orgId} and id = ${sourceId}`
  );
  await tx.execute(
    sql`delete from ledger.slack_installs where org_id = ${orgId} and source_id = ${sourceId}`
  );
  await tx.execute(
    sql`delete from ledger.bot_messages where org_id = ${orgId} and source_id = ${sourceId}`
  );
  return seq;
};

export const eraseSource = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  at: Date
) =>
  storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      await lockSource(tx, orgId, sourceId);
      return {
        seq: await eraseLockedSource(tx, orgId, sourceId, at),
        result: undefined,
      };
    })
  );

export const eraseUninstalled = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  disabledAt: Date,
  at: Date
) =>
  storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      await lockSource(tx, orgId, sourceId);
      const { rows } = await tx.execute(sql`
        delete from ledger.slack_installs
        where org_id = ${orgId} and source_id = ${sourceId} and disabled_at = ${disabledAt}
        returning source_id`);
      if (rows.length === 0) {
        return unchanged(false);
      }
      return {
        seq: await eraseLockedSource(tx, orgId, sourceId, at),
        result: true,
      };
    })
  );

export const WipeJob = Schema.Struct({
  org_id: OrganizationId,
  scope: Schema.Literal("message", "channel", "source"),
  key: Schema.String,
  generation: Schema.Number,
  source_id: SourceId,
});
export type WipeJob = typeof WipeJob.Type;

export interface WipeLease {
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

export const whileUninstalled = <A, E>(
  db: LedgerDb,
  job: WipeJob,
  hold: () => Promise<Exit.Exit<A, E>>
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const { rows } = await tx.execute(sql`
        select 1 from ledger.sources
        where org_id = ${job.org_id} and id = ${job.source_id}
          and not enabled and generation = ${job.generation + 1}
        for update`);
      return rows.length === 0 ? Option.none() : Option.some(await hold());
    })
  );

export const claimWipeJobs = (db: LedgerDb, limit: number, lease: WipeLease) =>
  select(
    db,
    WipeJob,
    sql`with due as (
        select org_id, scope, key, generation from ledger.wipe_jobs
        where (state = 'pending' or (state = 'leased' and lease_until < ${lease.now}))
        order by created_at limit ${limit}
        for update skip locked
      ), taken as (
        update ledger.wipe_jobs j
        set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = j.attempts + 1
        from due
        where j.org_id = due.org_id and j.scope = due.scope and j.key = due.key and j.generation = due.generation
        returning j.org_id, j.scope, j.key, j.generation
      )
      select t.org_id, t.scope, t.key, t.generation, x.source_id
      from taken t join ledger.erasures x
        on x.org_id = t.org_id and x.scope = t.scope and x.key = t.key and x.generation = t.generation`
  );

export const finishWipe = (
  db: LedgerDb,
  job: WipeJob,
  token: string,
  at: Date
) =>
  storeCall(() =>
    db.execute(sql`
      update ledger.wipe_jobs set state = 'done', done_at = ${at}, lease_until = null, lease_token = null
      where org_id = ${job.org_id} and scope = ${job.scope} and key = ${job.key}
        and generation = ${job.generation} and lease_token = ${token}`)
  );

const CoveredEvent = Schema.Struct({
  id: Schema.String,
  key_scope: Schema.String,
});

export const coveredEvents = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  key: string
) =>
  select(
    db,
    CoveredEvent,
    sql`select id, key_scope from ledger.events
      where org_id = ${orgId} and source_id = ${sourceId}
        and ${coversMessage(sql`logical_id`, sql`${`${sourceId}:${key}`}`)}`
  );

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
  );

const CarryingDelivery = Schema.Struct({
  key_scope: Schema.String,
  id: Schema.String,
  payload: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  message_keys: Schema.Array(Schema.String),
  received_at: Stamp,
});

export const carryingDeliveries = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  key: string
) =>
  select(
    db,
    CarryingDelivery,
    sql`select id, key_scope, payload, message_keys, received_at from ledger.deliveries
      where org_id = ${orgId} and source_id = ${sourceId} and message_keys @> ${textArray([key])}`
  );

export const replacePayload = (
  db: LedgerDb,
  orgId: string,
  deliveryId: string,
  payload: Uint8Array | null,
  messageKeys: readonly string[]
) =>
  storeCall(() =>
    db.execute(
      sql`update ledger.deliveries set payload = ${payload}, message_keys = ${textArray(messageKeys)} where org_id = ${orgId} and id = ${deliveryId}`
    )
  );

export const scopesOf = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string | undefined
) =>
  select(
    db,
    Schema.Struct({ key_scope: Schema.String }),
    sql`select key_scope from (
        select key_scope from ledger.events where org_id = ${orgId} and source_id = ${sourceId}
        union select key_scope from ledger.deliveries where org_id = ${orgId} and source_id = ${sourceId}
        union select 'ledger:' || ${orgId} || ':' || ${sourceId} || ':' || target from ledger.source_targets where org_id = ${orgId} and source_id = ${sourceId}
        union select 'ledger:' || ${orgId} || ':' || ${sourceId}
      ) scopes
      where ${channelId === undefined ? sql`true` : sql`key_scope = ${`ledger:${orgId}:${sourceId}:${channelId}`}`}`
  );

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
