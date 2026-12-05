import { Schema } from "effect";
import { RejectReason } from "../schema/events-write";
import type { SourceId } from "../schema/ids";
import { Text } from "../schema/text";

export const DeliveryId = Schema.String.pipe(
  Schema.pattern(/^dlv_[0-9a-z]{26}$/),
  Schema.brand("DeliveryId")
);
export type DeliveryId = typeof DeliveryId.Type;

export const DropReason = Schema.Literal(
  "source_disabled",
  "erased",
  "unchosen",
  "stale_generation"
);
export type DropReason = typeof DropReason.Type;

export const DoorResult = Schema.Union(
  Schema.TaggedStruct("accepted", { deliveryId: DeliveryId }),
  Schema.TaggedStruct("duplicate", { deliveryId: DeliveryId }),
  Schema.TaggedStruct("dropped", { reason: DropReason })
);
export type DoorResult = typeof DoorResult.Type;

export const DeliveryReason = Schema.Union(
  RejectReason,
  Schema.Literal("invalid_json", "mapping", "stale_generation", "attempts")
);
export type DeliveryReason = typeof DeliveryReason.Type;

export const DeliveryState = Schema.Literal(
  "pending",
  "leased",
  "done",
  "held",
  "failed"
);
export type DeliveryState = typeof DeliveryState.Type;

export const StoredPayload = Schema.Struct({
  headers: Schema.Record({ key: Text(100), value: Text(1000) }),
  body: Schema.String,
});
export type StoredPayload = typeof StoredPayload.Type;

export interface NewDelivery {
  readonly batchId?: string;
  readonly deliveryKey: string;
  readonly messageKeys?: readonly string[];
  readonly payload: StoredPayload;
  readonly sourceId: SourceId;
  readonly target?: string;
  readonly targetGeneration?: number;
}
