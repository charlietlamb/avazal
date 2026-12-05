import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Mapping } from "../../sources/generic/mapping";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { NEXT_SEQ, takenSeq } from "../../store/visibility-seq";
import { seqWrite } from "../../store/watermark";
import { DELIVERY_CHANNEL } from "./delivery-repository";
import type { SourcePatch } from "./source-record";

const UNMAPPED = "unmapped";

export interface Remap {
  readonly at: Date;
  readonly batchId: string;
  readonly mapping: Mapping | undefined;
  readonly orgId: string;
  readonly sourceId: string;
}

const jsonbOf = (mapping: Mapping | undefined) =>
  sql`${mapping === undefined ? null : JSON.stringify(mapping)}::jsonb`;

const replay = async (tx: LedgerTx, remap: Remap) => {
  const { orgId, sourceId, batchId, at } = remap;
  await tx.execute(sql`
    insert into ledger.batches (org_id, id, source_id, kind, mapping_version, mapping, created_at)
    select ${orgId}, ${batchId}, ${sourceId}, 'replay', ${remap.mapping?.version ?? UNMAPPED}, ${jsonbOf(remap.mapping)},
      greatest(${at}::timestamptz, max(created_at) + interval '1 microsecond')
    from ledger.batches where org_id = ${orgId} and source_id = ${sourceId} and kind = 'replay' `);
  await tx.execute(sql`
    insert into ledger.deliveries (org_id, id, source_id, batch_id, replay_of, key_scope, generation, payload, received_at, message_keys)
    select org_id, 'dlv_' || substr(md5(${batchId} || id), 1, 26), source_id, ${batchId}, id, key_scope, generation, payload, received_at, message_keys
    from ledger.deliveries
    where org_id = ${orgId} and source_id = ${sourceId} and replay_of is null and payload is not null`);
  await tx.execute(sql`select pg_notify(${DELIVERY_CHANNEL}, ${orgId})`);
};

export const remapSource = (db: LedgerDb, remap: Remap) =>
  seqWrite(db, remap.orgId, async (tx) => {
    const { rows } = await tx.execute(sql`
      update ledger.sources set mapping = ${jsonbOf(remap.mapping)}
      where org_id = ${remap.orgId} and id = ${remap.sourceId} and kind = 'generic' returning id`);
    if (rows.length === 0) {
      return { seq: 0, result: false };
    }
    await replay(tx, remap);
    return { seq: 0, result: true };
  });

const UpdatedRow = Schema.Struct({ remapped: Schema.Boolean });

export interface SourceUpdate extends Omit<Remap, "mapping"> {
  readonly patch: SourcePatch;
}

export const updateSourceReplaying = (db: LedgerDb, update: SourceUpdate) =>
  seqWrite(db, update.orgId, async (tx) => {
    const { orgId, sourceId, patch } = update;
    const mapping = jsonbOf(patch.mapping);
    const remapping = patch.mapping !== undefined;
    const enabled = sql`${patch.enabled ?? null}::boolean`;
    const { rows } = await tx.execute(sql`
      with held as (
        select mapping as previous, enabled as was_enabled from ledger.sources
        where org_id = ${orgId} and id = ${sourceId}
          and (not ${remapping}::boolean or kind = 'generic') for update)
      update ledger.sources
      set name = coalesce(${patch.name ?? null}, name),
        enabled = coalesce(${enabled}, enabled),
        visibility_seq = case when ${enabled} <> held.was_enabled then ${NEXT_SEQ} else visibility_seq end,
        mapping = case when ${remapping}::boolean then ${mapping} else ledger.sources.mapping end
      from held
      where org_id = ${orgId} and id = ${sourceId}
        and (${enabled} is not true or not exists (
          select 1 from ledger.erasures x
          where x.org_id = ${orgId} and x.source_id = ${sourceId} and x.scope = 'source'
        ))
      returning (${remapping}::boolean and held.previous is distinct from ${mapping}) as remapped,
        (case when ${enabled} <> held.was_enabled then visibility_seq end)::text as seq`);
    const [row] = rows;
    if (row === undefined) {
      return { seq: 0, result: false };
    }
    if (Schema.decodeUnknownSync(UpdatedRow)(row).remapped) {
      await replay(tx, { ...update, mapping: patch.mapping });
    }
    return { seq: takenSeq(rows), result: true };
  });
