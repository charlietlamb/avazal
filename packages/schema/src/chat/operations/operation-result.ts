import { Schema } from "effect";
import { ConnectRecovery } from "../connections/connect";

export const OperationId = Schema.String.pipe(
  Schema.pattern(
    /^\d{13}_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  )
);
export const newOperationId = (now: number) => `${now}_${crypto.randomUUID()}`;
export const operationStartedAt = (id: string) => Number(id.split("_")[0]);
export const OPERATION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export const OperationHeaders = Schema.Struct({
  "x-avazal-operation-id": Schema.optional(OperationId),
});
export type OperationHeaders = typeof OperationHeaders.Type;

export const OperationOutcome = Schema.Union(
  Schema.TaggedStruct("Pending", {}),
  Schema.TaggedStruct("Succeeded", { value: Schema.Unknown }),
  Schema.TaggedStruct("Rejected", {
    reason: Schema.String,
    reconnect: Schema.optional(Schema.Boolean),
    recovery: Schema.optional(ConnectRecovery),
  }),
  Schema.TaggedStruct("Unresolved", {
    reason: Schema.String,
    delivered: Schema.Boolean,
  })
);
export type OperationOutcome = typeof OperationOutcome.Type;
export const OperationReceipt = Schema.Struct({
  id: OperationId,
  outcome: OperationOutcome,
});
export type OperationReceipt = typeof OperationReceipt.Type;
