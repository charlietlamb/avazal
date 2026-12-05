import { sql } from "drizzle-orm";
import type { RejectReason } from "../../schema/events-write";
import type { Mapping } from "../../sources/generic/mapping";
import type { Outcome } from "../../store/append-outcomes";
import type { DeliveryLease } from "../../store/append-request";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import type { PreparedEvent } from "../../store/prepare-event";
import type { DeliveryReason } from "../delivery";
import { finishDelivery } from "./delivery-claims";

export interface MappedDelivery {
  readonly keyless: ReadonlyMap<string, string | undefined>;
  readonly lease: DeliveryLease;
  readonly mapping: Mapping | undefined;
  readonly slots: readonly string[];
}

export interface DeliveryOutput extends MappedDelivery {
  readonly reason: RejectReason | undefined;
}

export const completeMappedDelivery = async (
  tx: LedgerTx,
  orgId: string,
  output: DeliveryOutput,
  items: readonly PreparedEvent[],
  outcomes: readonly Outcome[],
  at: Date
) => {
  const { lease, slots } = output;
  const eventIds: string[] = [];
  const acceptedSlots: string[] = [];
  const acceptedLogicalIds: string[] = [];
  let reason = output.reason;
  for (const [index, outcome] of outcomes.entries()) {
    if (outcome._tag === "rejected") {
      reason ??= outcome.reason;
    } else {
      const slot = slots[index];
      const item = items[index];
      if (slot === undefined || item === undefined) {
        throw new Error("Mapped event is missing its delivery slot");
      }
      eventIds.push(outcome.id);
      acceptedSlots.push(slot);
      acceptedLogicalIds.push(item.logicalId);
    }
  }
  if (eventIds.length > 0) {
    await tx.execute(sql`
      insert into ledger.delivery_events (org_id, delivery_id, slot, logical_id)
      select ${orgId}, ${lease.id}, s, l
      from unnest(${textArray(acceptedSlots)}, ${textArray(acceptedLogicalIds)}) as o(s, l)
      on conflict do nothing`);
    await tx.execute(sql`
      insert into ledger.match_queue (org_id, event_id, due_at)
      select distinct ${orgId}, e, ${at}::timestamptz
      from unnest(${textArray(eventIds)}) as o(e)
      on conflict do nothing`);
  }
  await finishDelivery(tx, { org_id: orgId, id: lease.id }, lease.token, {
    state: "done",
    reason,
    eventIds,
  });
};

export const retryMappedDelivery = (
  tx: LedgerTx,
  orgId: string,
  { id, token }: DeliveryLease
) =>
  tx.execute(sql`
    update ledger.deliveries
    set state = 'pending', lease_until = null, lease_token = null, attempts = attempts - 1
    where org_id = ${orgId} and id = ${id} and lease_token = ${token}`);

export const settleMappedDelivery = (
  tx: LedgerTx,
  orgId: string,
  { id, token }: DeliveryLease,
  reason: DeliveryReason
) =>
  finishDelivery(tx, { org_id: orgId, id }, token, {
    state: "done",
    reason,
    eventIds: [],
  });
