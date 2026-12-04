import { sql } from "drizzle-orm";
import { currentVersions } from "../db/tables/current-versions";
import { edges } from "../db/tables/edges";
import { events } from "../db/tables/events";
import { versionLog } from "../db/tables/version-log";
import {
  classify,
  type Outcome,
  rejected,
  sourceEnabled,
} from "./append-outcomes";
import { unresolvedRefs } from "./append-refs";
import type { AppendMode } from "./append-request";
import type { LedgerDb, LedgerTx } from "./ledger-db";
import { int8Array, textArray } from "./pg-array";
import type { PreparedEvent } from "./prepare-event";
import { lockWatermark, notifyTail, raiseWatermark } from "./watermark";

export interface Appended {
  readonly outcomes: readonly Outcome[];
  readonly seqs: ReadonlyMap<string, number>;
  readonly unseen: ReadonlySet<string>;
  readonly watermark: number;
}

const swapVersions = async (
  tx: LedgerTx,
  orgId: string,
  mode: AppendMode,
  fresh: readonly PreparedEvent[]
) => {
  const logged = await tx
    .insert(versionLog)
    .values(
      fresh.map(({ id, logicalId }) => ({
        orgId,
        logicalId,
        eventId: id,
        change: mode === "live" ? "append" : "replay",
      }))
    )
    .returning({ seq: versionLog.seq, logicalId: versionLog.logicalId });
  await tx.execute(sql`
    with closed as (
      update ledger.current_versions c set until_seq = n.seq
      from unnest(${textArray(logged.map((row) => row.logicalId))}, ${int8Array(logged.map((row) => row.seq))}) as n(logical_id, seq)
      where c.org_id = ${orgId} and c.logical_id = n.logical_id and c.until_seq is null
      returning c.event_id, n.seq
    )
    update ledger.edges g set until_seq = closed.seq
    from closed
    where g.org_id = ${orgId} and g.event_id = closed.event_id and g.origin = 'envelope' and g.until_seq is null`);
  const eventOf = new Map(fresh.map(({ id, logicalId }) => [logicalId, id]));
  await tx.insert(currentVersions).values(
    logged.map(({ logicalId, seq }) => ({
      orgId,
      logicalId,
      seq,
      eventId: eventOf.get(logicalId) ?? "",
    }))
  );
  return Math.max(...logged.map(({ seq }) => seq));
};

const insertEdges = async (
  tx: LedgerTx,
  orgId: string,
  fresh: readonly PreparedEvent[],
  seqs: ReadonlyMap<string, number>,
  foreign: ReadonlySet<string>
) => {
  const rows = fresh.flatMap((event) =>
    event.refs
      .filter((ref) => !foreign.has(ref.to))
      .map((ref) => ({
        orgId,
        key: ref.key,
        fromRef: event.id,
        toRef: ref.to,
        rel: ref.rel,
        relClass: ref.relClass,
        tier: event.refTier,
        origin: "envelope",
        basis: event.basis,
        eventId: event.id,
        seq: seqs.get(event.id) ?? 0,
      }))
  );
  if (rows.length > 0) {
    await tx.insert(edges).values(rows).onConflictDoNothing();
  }
};

const insertFresh = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  fresh: readonly PreparedEvent[],
  items: readonly PreparedEvent[]
) => {
  const appended = await tx
    .insert(events)
    .values(
      fresh.map(({ refs, refTier, basis, ...event }) => ({
        ...event,
        orgId,
        sourceId,
      }))
    )
    .returning({ id: events.id, seq: events.seq });
  const seqs = new Map(appended.map(({ id, seq }) => [id, seq]));
  const watermark = await swapVersions(tx, orgId, mode, fresh);
  const { foreign, unseen } = await unresolvedRefs(tx, orgId, watermark, items);
  await insertEdges(tx, orgId, fresh, seqs, foreign);
  return { unseen, seqs, watermark };
};

export const appendEvents = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  items: readonly PreparedEvent[]
) =>
  db.transaction(async (tx): Promise<Appended> => {
    const watermark = await lockWatermark(tx, orgId);
    if (!(await sourceEnabled(tx, orgId, sourceId))) {
      const outcomes = items.map(() => rejected("source_disabled"));
      return { unseen: new Set(), outcomes, seqs: new Map(), watermark };
    }
    const outcomes = await classify(tx, orgId, sourceId, mode, items);
    const fresh = items.filter(
      (_, index) => outcomes[index]?._tag === "created"
    );
    if (fresh.length === 0) {
      const { unseen } = await unresolvedRefs(tx, orgId, watermark, items);
      return { unseen, outcomes, seqs: new Map(), watermark };
    }
    const inserted = await insertFresh(tx, orgId, sourceId, mode, fresh, items);
    await raiseWatermark(tx, orgId, inserted.watermark);
    await notifyTail(tx, orgId);
    return { outcomes, ...inserted };
  });
