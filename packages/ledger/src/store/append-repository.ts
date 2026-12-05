import { events } from "../db/tables/events";
import {
  completeMappedDelivery,
  type DeliveryOutput,
  retryMappedDelivery,
  settleMappedDelivery,
} from "../intake/store/delivery-output";
import { backDeliveries } from "../intake/versions/back-deliveries";
import { fenceDeliveries } from "../intake/versions/fence-deliveries";
import { holdConflicts } from "../intake/versions/hold-conflicts";
import { mappedFence } from "../intake/versions/mapped-fence";
import { authorizeReplay } from "../intake/versions/replay-authority";
import { swapVersions } from "../intake/versions/swap-versions";
import type { RejectReason } from "../schema/events-write";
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
  const appended =
    fresh.length === 0
      ? []
      : await tx
          .insert(events)
          .values(
            fresh.map(
              ({
                refs,
                refTier,
                basis,
                expects,
                delivery,
                replayBlocked,
                ...event
              }) => ({
                ...event,
                orgId,
                sourceId,
              })
            )
          )
          .returning({ id: events.id, seq: events.seq });
  const seqs = new Map(appended.map(({ id, seq }) => [id, seq]));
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

const refusal = (items: readonly PreparedEvent[], reason: RejectReason) => ({
  seq: 0,
  result: {
    unseen: new Set<string>(),
    outcomes: items.map(() => rejected(reason)),
    seqs: new Map<string, number>(),
  },
});

const writeMapped = async (
  tx: LedgerTx,
  floor: number,
  orgId: string,
  sourceId: string,
  items: readonly PreparedEvent[],
  delivery: DeliveryOutput,
  at: Date
) => {
  const fence = await mappedFence(tx, orgId, sourceId, delivery);
  if (fence.status === "retry") {
    await retryMappedDelivery(tx, orgId, delivery.lease);
    return refusal(items, "conflict");
  }
  if (fence.status !== "owned") {
    if (fence.status !== "lease_lost") {
      await settleMappedDelivery(tx, orgId, delivery.lease, fence.status);
    }
    return refusal(
      items,
      fence.status === "stale_generation" ? "erased" : fence.status
    );
  }
  const replayOf = fence.replayOf;
  const authorized =
    replayOf === undefined
      ? items
      : await authorizeReplay(tx, orgId, replayOf, items);
  const written = await writeEvents(
    tx,
    floor,
    orgId,
    sourceId,
    replayOf === undefined ? "live" : "replay",
    authorized
  );
  await completeMappedDelivery(
    tx,
    orgId,
    delivery,
    authorized,
    written.result.outcomes,
    at
  );
  return written;
};

export const appendEvents = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  items: readonly PreparedEvent[],
  at: Date,
  delivery?: DeliveryOutput
) =>
  seqWrite<Appended>(db, orgId, async (tx, floor) => {
    if (!(await sourceEnabled(tx, orgId, sourceId))) {
      if (delivery !== undefined) {
        await settleMappedDelivery(
          tx,
          orgId,
          delivery.lease,
          "source_disabled"
        );
      }
      return refusal(items, "source_disabled");
    }
    return delivery === undefined
      ? writeEvents(tx, floor, orgId, sourceId, mode, items)
      : writeMapped(tx, floor, orgId, sourceId, items, delivery, at);
  });
