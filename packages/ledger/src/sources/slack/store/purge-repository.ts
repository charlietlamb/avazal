import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { rowsOf, storeCall } from "../../../store/store-call";
import { NEXT_SEQ, takenSeq } from "../../../store/visibility-seq";
import { seqWrite } from "../../../store/watermark";
import { lockTarget } from "./channel-repository";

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
    insert into ledger.wipe_jobs (org_id, source_id, scope, key, generation, created_at)
    values (${erased.orgId}, ${erased.sourceId}, ${erased.scope}, ${erased.key}, ${erased.generation}, ${erased.at})
    on conflict do nothing`);
  return takenSeq(rows);
};

const unchanged = <A>(result: A) => ({ seq: 0, result });

const Generation = Schema.Struct({ generation: Schema.Number });

const sourceGeneration = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string
) => {
  const { rows } = await tx.execute(
    sql`select generation from ledger.sources where org_id = ${orgId} and id = ${sourceId}`
  );
  return rowsOf(Generation)(rows)[0]?.generation;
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
  const { rows } = await tx.execute(sql`
    select generation from ledger.sources s where org_id = ${orgId} and id = ${sourceId}
      and not exists (
        select 1 from ledger.erasures x where x.org_id = s.org_id and x.source_id = s.id and x.scope = 'source'
      )`);
  const generation = rowsOf(Generation)(rows)[0]?.generation;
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
