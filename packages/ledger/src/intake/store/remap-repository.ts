import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Mapping } from "../../sources/generic/mapping";
import {
  activeGithubApp,
  lockGithubSources,
} from "../../sources/github/install/github-connections";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";
import { NEXT_SEQ, takenSeq } from "../../store/visibility-seq";
import { seqWrite } from "../../store/watermark";
import { DELIVERY_CHANNEL } from "./delivery-repository";
import { retireManualGithub } from "./github-manual-retirement";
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
    values (${orgId}, ${batchId}, ${sourceId}, 'replay', ${remap.mapping?.version ?? UNMAPPED}, ${jsonbOf(remap.mapping)}, ${at})`);
  await tx.execute(sql`
    insert into ledger.deliveries (org_id, id, source_id, batch_id, replay_of, key_scope, generation, payload, received_at)
    select org_id, 'dlv_' || substr(md5(${batchId} || id), 1, 26), source_id, ${batchId}, id, key_scope, generation, payload, received_at
    from ledger.deliveries
    where org_id = ${orgId} and source_id = ${sourceId} and replay_of is null and payload is not null`);
  await tx.execute(sql`select pg_notify(${DELIVERY_CHANNEL}, ${orgId})`);
};

export const remapSource = (db: LedgerDb, remap: Remap) =>
  db.transaction(async (tx) => {
    const { rows } = await tx.execute(sql`
      update ledger.sources set mapping = ${jsonbOf(remap.mapping)}
      where org_id = ${remap.orgId} and id = ${remap.sourceId} and retired_at is null returning id`);
    if (rows.length === 0) {
      return false;
    }
    await replay(tx, remap);
    return true;
  });

const UpdatedRow = Schema.Struct({ remapped: Schema.Boolean });
const ManualGithub = Schema.Struct({
  appActive: Schema.Boolean,
  retired: Schema.Boolean,
});

export interface SourceUpdate extends Omit<Remap, "mapping"> {
  readonly patch: SourcePatch;
}

const updateManualGithub = async (tx: LedgerTx, update: SourceUpdate) => {
  const { orgId, sourceId, patch } = update;
  await lockGithubSources(tx, orgId);
  const { rows } = await tx.execute(sql`
    select retired_at is not null as retired, ${activeGithubApp(orgId)} as "appActive"
    from ledger.sources where org_id = ${orgId} and id = ${sourceId} and kind = 'github'`);
  const manual = rowsOf(ManualGithub)(rows)[0];
  if (patch.retire) {
    if (!manual || manual.retired) {
      return { seq: 0, result: Boolean(manual) };
    }
    return retireManualGithub(tx, orgId, sourceId, update.at, patch.name);
  }
  if (manual?.retired) {
    return { seq: 0, result: "github_manual_retired" as const };
  }
  if (manual?.appActive) {
    return { seq: 0, result: "github_app_active" as const };
  }
};

export const updateSourceReplaying = (db: LedgerDb, update: SourceUpdate) =>
  seqWrite<boolean | "github_app_active" | "github_manual_retired">(
    db,
    update.orgId,
    async (tx) => {
      const { orgId, sourceId, patch } = update;
      if (patch.retire || patch.enabled === true) {
        const manualChange = await updateManualGithub(tx, update);
        if (manualChange) {
          return manualChange;
        }
      }
      const mapping = jsonbOf(patch.mapping);
      const remapping = patch.mapping !== undefined;
      const enabled = sql`${patch.enabled ?? null}::boolean`;
      const { rows } = await tx.execute(sql`
      with held as (
        select mapping as previous, enabled as was_enabled from ledger.sources
        where org_id = ${orgId} and id = ${sourceId} for update)
      update ledger.sources
      set name = coalesce(${patch.name ?? null}, name),
        enabled = coalesce(${enabled}, enabled),
        visibility_seq = case when ${enabled} <> held.was_enabled then ${NEXT_SEQ} else visibility_seq end,
        mapping = case when ${remapping}::boolean and retired_at is null then ${mapping} else ledger.sources.mapping end
      from held
      where org_id = ${orgId} and id = ${sourceId}
      returning (${remapping}::boolean and retired_at is null and held.previous is distinct from ${mapping}) as remapped,
        (case when ${enabled} <> held.was_enabled then visibility_seq end)::text as seq`);
      const [row] = rows;
      if (row === undefined) {
        return { seq: 0, result: false };
      }
      if (Schema.decodeUnknownSync(UpdatedRow)(row).remapped) {
        await replay(tx, { ...update, mapping: patch.mapping });
      }
      return { seq: takenSeq(rows), result: true };
    }
  );
