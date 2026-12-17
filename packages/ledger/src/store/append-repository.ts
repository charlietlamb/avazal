import { Array as Arr } from "effect";
import { events } from "../db/tables/events";
import { backDeliveries } from "../intake/versions/back-deliveries";
import { fenceDeliveries } from "../intake/versions/fence-deliveries";
import { holdConflicts } from "../intake/versions/hold-conflicts";
import { swapVersions } from "../intake/versions/swap-versions";
import {
  classify,
  type Outcome,
  rejected,
  sourceEnabled,
} from "./append-outcomes";
import { unresolvedRefs } from "./append-refs";
import type { AppendMode } from "./append-request";
import { insertEdges } from "./envelope-edges";
import type { LedgerDb, LedgerTx } from "./ledger-db";
import type { PreparedEvent } from "./prepare-event";
import { seqWrite } from "./watermark";
import { WRITE_BATCH_ROWS } from "./write-batch-rows";

export interface Appended {
  readonly outcomes: readonly Outcome[];
  readonly seqs: ReadonlyMap<string, number>;
  readonly unseen: ReadonlySet<string>;
}

const insertFresh = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  fresh: readonly PreparedEvent[],
  reopened: readonly PreparedEvent[],
  items: readonly PreparedEvent[]
) => {
  const seqs = new Map<string, number>();
  for (const batch of Arr.chunksOf(fresh, WRITE_BATCH_ROWS)) {
    const appended = await tx
      .insert(events)
      .values(
        batch.map(({ refs, refTier, basis, expects, delivery, ...event }) => ({
          ...event,
          orgId,
          sourceId,
        }))
      )
      .returning({ id: events.id, seq: events.seq });
    for (const { id, seq } of appended) {
      seqs.set(id, seq);
    }
  }
  const watermark = await swapVersions(tx, orgId, [
    ...fresh.map(({ id, logicalId }) => ({
      logicalId,
      eventId: id,
      change: mode === "live" ? ("append" as const) : ("replay" as const),
    })),
    ...reopened.map(({ id, logicalId }) => ({
      logicalId,
      eventId: id,
      change: "reactivate" as const,
    })),
  ]);
  const { foreign, unseen } = await unresolvedRefs(tx, orgId, watermark, items);
  await insertEdges(tx, orgId, fresh, seqs, foreign);
  return { unseen, seqs, watermark };
};

export const writeEvents = async (
  tx: LedgerTx,
  floor: number,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  items: readonly PreparedEvent[]
) => {
  const refusals = await fenceDeliveries(
    tx,
    orgId,
    items.flatMap(({ delivery }) => (delivery ? [delivery] : []))
  );
  const outcomes = await classify(tx, orgId, sourceId, mode, items, refusals);
  await backDeliveries(
    tx,
    orgId,
    items.flatMap(({ delivery, id }, index) =>
      delivery !== undefined && outcomes[index]?._tag !== "rejected"
        ? [{ deliveryId: delivery.id, eventId: id }]
        : []
    )
  );
  await holdConflicts(
    tx,
    orgId,
    sourceId,
    items.flatMap(({ delivery, logicalId }, index) => {
      const outcome = outcomes[index];
      return delivery !== undefined &&
        mode === "live" &&
        outcome?._tag === "rejected" &&
        outcome.reason === "conflict"
        ? [{ deliveryId: delivery.id, leaseToken: delivery.token, logicalId }]
        : [];
    })
  );
  const fresh = items.filter((_, index) => outcomes[index]?._tag === "created");
  const reopened = items.filter((_, index) => {
    const outcome = outcomes[index];
    return outcome?._tag === "duplicate" && outcome.reopens;
  });
  if (fresh.length === 0 && reopened.length === 0) {
    const { unseen } = await unresolvedRefs(tx, orgId, floor, items);
    return { seq: 0, result: { unseen, outcomes, seqs: new Map() } };
  }
  const { watermark, ...inserted } = await insertFresh(
    tx,
    orgId,
    sourceId,
    mode,
    fresh,
    reopened,
    items
  );
  return { seq: watermark, result: { outcomes, ...inserted } };
};

export const appendEvents = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  items: readonly PreparedEvent[]
) =>
  seqWrite<Appended>(db, orgId, async (tx, floor) => {
    if (!(await sourceEnabled(tx, orgId, sourceId))) {
      const outcomes = items.map(() => rejected("source_disabled"));
      return {
        seq: 0,
        result: { unseen: new Set(), outcomes, seqs: new Map() },
      };
    }
    return writeEvents(tx, floor, orgId, sourceId, mode, items);
  });
