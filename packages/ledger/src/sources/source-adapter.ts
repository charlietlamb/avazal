import { DateTime, type Effect, Schema } from "effect";
import type { Scheme } from "../intake/schemes/scheme";
import { EventInput } from "../schema/envelope";
import type { SourceId } from "../schema/ids";
import { Text } from "../schema/text";
import { RefTier, SlackTriggerMessage } from "../store/append-request";
import type { Mapping } from "./generic/mapping";

export const MAX_OUTPUTS = 100;

export const MappedEvent = Schema.Struct({
  slot: Text(200),
  eventKey: Schema.optional(Text(300)),
  target: Schema.optional(Text(256).pipe(Schema.pattern(/^[^:\s]+$/))),
  event: EventInput,
  slackTriggerMessage: Schema.optional(SlackTriggerMessage),
  refTier: RefTier,
});
export type MappedEvent = typeof MappedEvent.Type;

export const MappedEvents = Schema.Array(MappedEvent).pipe(
  Schema.maxItems(MAX_OUTPUTS)
);

export const received = (
  basis: string,
  delivery: StoredDelivery,
  data?: unknown
) => ({
  slot: "root",
  refTier: "asserted" as const,
  event: {
    type: `${basis}.received`,
    subject: `delivery:${delivery.deliveryId}`,
    title: "Received an unmapped delivery",
    occurredAt: DateTime.formatIso(delivery.receivedAt),
    ...(typeof data === "object" && data !== null ? { data } : {}),
  },
});

export class MappingFailed extends Schema.TaggedError<MappingFailed>()(
  "MappingFailed",
  { reason: Text(200) }
) {}

export interface StoredDelivery {
  readonly body: unknown;
  readonly deliveryId: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly receivedAt: DateTime.Utc;
  readonly sourceId: SourceId;
}

interface SourceSettings {
  readonly mapping: Mapping | undefined;
}

export interface SourceAdapterShape {
  readonly basis: string;
  readonly keptHeaders: readonly string[];
  readonly map: (
    delivery: StoredDelivery,
    settings: SourceSettings
  ) => Effect.Effect<readonly MappedEvent[], MappingFailed>;
  readonly mappable: boolean;
  readonly scheme: Scheme;
}
