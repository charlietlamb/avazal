import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";
import { readSlots } from "../store/delivery-claims";
import type { MappedDelivery } from "../store/delivery-output";
import { batchQuarantined } from "./batch-backing";

const DeliveryFence = Schema.Struct({
  generation: Schema.NullOr(Schema.Number),
  target: Schema.String,
  payload: Schema.Boolean,
  kind: Schema.NullOr(Schema.String),
  quarantined: Schema.Boolean,
  superseded: Schema.Boolean,
  mappingChanged: Schema.Boolean,
  sourceGeneration: Schema.Number,
  original: Schema.String,
});

const Target = Schema.Struct({ generation: Schema.Number });

export const mappedFence = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  { keyless, lease, mapping }: MappedDelivery
) => {
  const { rows } = await tx.execute(sql`
    select d.generation, split_part(d.key_scope, ':', 4) as target,
      d.payload is not null as payload, b.kind,
      ${batchQuarantined(sql`d.org_id`, sql`d.source_id`, sql`d.batch_id`)} as quarantined,
      coalesce(d.replay_of, d.id) as original,
      s.generation as "sourceGeneration",
      d.batch_id is null and s.mapping is distinct from ${mapping === undefined ? null : JSON.stringify(mapping)}::jsonb as "mappingChanged",
      b.kind = 'replay' and exists (
        select 1 from ledger.batches newer
        where newer.org_id = b.org_id and newer.source_id = b.source_id and newer.kind = 'replay'
          and (newer.created_at, newer.id) > (b.created_at, b.id)
      ) is true as superseded
    from ledger.deliveries d
    join ledger.sources s on s.org_id = d.org_id and s.id = d.source_id
    left join ledger.batches b on b.org_id = d.org_id and b.id = d.batch_id and b.source_id = d.source_id
    where d.org_id = ${orgId} and d.source_id = ${sourceId}
      and d.id = ${lease.id} and d.state = 'leased' and d.lease_token = ${lease.token}
      and (d.batch_id is null or b.id is not null)
    for update of d`);
  const delivery = rowsOf(DeliveryFence)(rows)[0];
  if (delivery === undefined) {
    return { status: "lease_lost" } as const;
  }
  const { target, generation, sourceGeneration } = delivery;
  let current: number | undefined = sourceGeneration;
  if (target !== "") {
    const locked = await tx.execute(sql`
      select generation from ledger.source_targets
      where org_id = ${orgId} and source_id = ${sourceId} and target = ${target}
      for share`);
    current = rowsOf(Target)(locked.rows)[0]?.generation;
  }
  if (generation !== current) {
    return { status: "stale_generation" } as const;
  }
  if (!delivery.payload) {
    return { status: "erased" } as const;
  }
  if (delivery.quarantined) {
    return { status: "quarantined" } as const;
  }
  if (delivery.superseded) {
    return { status: "conflict" } as const;
  }
  if (delivery.mappingChanged) {
    return { status: "retry" } as const;
  }
  if (keyless.size > 0) {
    const currentSlots = await readSlots(tx, orgId, delivery.original);
    for (const [slot, logicalId] of keyless) {
      if (currentSlots.get(slot) !== logicalId) {
        return { status: "retry" } as const;
      }
    }
  }
  return {
    status: "owned",
    replayOf: delivery.kind === "replay" ? delivery.original : undefined,
  } as const;
};
