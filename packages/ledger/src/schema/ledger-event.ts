import { Schema } from "effect";
import {
  ActorKey,
  EventData,
  EventType,
  MAX_REFS,
  SubjectKey,
} from "./envelope";
import {
  EventId,
  LogicalId,
  OrganizationId,
  PersonId,
  Seq,
  SourceId,
} from "./ids";
import { EventLink } from "./link";
import { Text } from "./text";

export const TimeSource = Schema.Literal("occurred", "received");
export type TimeSource = typeof TimeSource.Type;

export const Format = Schema.Literal("concise", "detailed");
export type Format = typeof Format.Type;

export const ListFormat = Schema.Literal("concise", "preview", "detailed");
export type ListFormat = typeof ListFormat.Type;

export const LedgerEvent = Schema.Struct({
  id: EventId,
  seq: Seq,
  organizationId: OrganizationId,
  sourceId: SourceId,
  logicalId: LogicalId,
  type: EventType,
  subject: SubjectKey,
  title: Text(300),
  occurredAt: Schema.DateTimeUtc,
  receivedAt: Schema.DateTimeUtc,
  timeSource: TimeSource,
  actor: Schema.optional(ActorKey),
  person: Schema.optional(PersonId),
  refs: Schema.Array(EventLink).pipe(Schema.maxItems(MAX_REFS)),
  text: Schema.optional(Text(65_536)),
  url: Schema.optional(Text(2048)),
  data: Schema.optional(EventData),
});
export type LedgerEvent = typeof LedgerEvent.Type;
