import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { PublicKind, SourceStatus } from "../api/sources/wire-kinds";
import {
  AskRef,
  EntityRef,
  EventRef,
  LinkEntityRef,
  PersonRef,
  SourceEntityRef,
  SubjectRef,
  WorkRef,
} from "./entity-ref";
import { EventType } from "./envelope";
import { EventId, Seq, SourceId, WorkId } from "./ids";
import { InboxDetail } from "./inbox-get";
import { Format } from "./ledger-event";
import { EvidenceField, Link, MAX_QUOTE } from "./link";
import { Text } from "./text";
import { WorkHeadline, WorkMember, WorkState } from "./work";
import { WorkView } from "./work-get";

export const EntityQuery = Schema.Struct({
  ref: EntityRef,
  format: Schema.optionalWith(Format, { default: () => "concise" as const }),
});
export type EntityQuery = typeof EntityQuery.Type;

export class EntityNotFound extends Schema.TaggedError<EntityNotFound>()(
  "EntityNotFound",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

const Display = { uri: Schema.String, title: Text(300) };

const EventEntity = Schema.Struct({
  ...Display,
  ref: EventRef,
  sourceId: SourceId,
  subject: SubjectRef,
  type: EventType,
  seq: Seq,
  occurredAt: Schema.DateTimeUtc,
  text: Schema.optional(Schema.String),
  url: Schema.optional(Text(2048)),
});

export const EntityCitation = Schema.Struct({
  ...Display,
  ref: EventRef,
  occurredAt: Schema.DateTimeUtc,
  url: Schema.optional(Text(2048)),
  forLink: Schema.optional(LinkEntityRef),
  field: Schema.optional(EvidenceField),
  quote: Schema.optional(Text(MAX_QUOTE)),
});
export type EntityCitation = typeof EntityCitation.Type;

const EntityLink = Schema.Struct({
  ...Display,
  ref: LinkEntityRef,
  from: Schema.Union(EventRef, SubjectRef),
  to: Schema.Union(EventRef, SubjectRef),
  ...Link.pick("rel", "tier", "basis", "confidence").fields,
  evidence: Schema.Array(EventId),
  evidenceUnavailable: Schema.optional(Schema.Literal(true)),
});

const Entity = Schema.Union(
  EventEntity,
  EntityLink,
  Schema.Struct({
    ...Display,
    ref: SubjectRef,
    latestEvent: EventRef,
    text: EventEntity.fields.text,
    url: EventEntity.fields.url,
  }),
  Schema.Struct({
    ...Display,
    ref: WorkRef,
    key: WorkHeadline.fields.key,
    board: WorkHeadline.fields.board,
    state: WorkState,
    anchor: Schema.optional(SubjectRef),
    mergedInto: Schema.optional(WorkId),
    members: Schema.Array(WorkMember),
    waiting: WorkView.fields.waiting,
  }),
  Schema.Struct({ ...Display, ref: PersonRef }),
  Schema.Struct({ ...Display, ref: AskRef, ...InboxDetail.fields }),
  Schema.Struct({
    ...Display,
    ref: SourceEntityRef,
    sourceKind: PublicKind,
    status: SourceStatus,
    lastEvent: Schema.optional(EventRef),
  })
);
export type Entity = typeof Entity.Type;

export const EntityView = Schema.Struct({
  entity: Entity,
  links: Schema.Array(EntityLink),
  evidence: Schema.Array(EntityCitation),
  omitted: Schema.optional(Schema.String),
});
export type EntityView = typeof EntityView.Type;
