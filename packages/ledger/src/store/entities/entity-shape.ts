import { Effect, Option, Schema } from "effect";
import { type EntityCitation, EntityNotFound } from "../../schema/entities-get";
import { type EntityRef, entityUri } from "../../schema/entity-ref";
import type { RefTarget } from "../../schema/envelope";
import { EventId } from "../../schema/ids";
import type { Format } from "../../schema/ledger-event";
import type { Receipt } from "./receipt-repository";

export const eventRef = (id: EventId) => ({ kind: "event" as const, id });

export const subjectRef = (
  id: Extract<EntityRef, { kind: "subject" }>["id"]
) => ({ kind: "subject" as const, id });

const isEvent = Schema.is(EventId);

export const endpointRef = (id: RefTarget) =>
  isEvent(id) ? eventRef(id) : subjectRef(id);

export const displayOf = <R extends EntityRef>(
  org: string,
  ref: R,
  title: string
) => ({ ref, uri: entityUri(org, ref), title });

export const citationOf = (
  org: string,
  receipt: Receipt,
  format: Format
): EntityCitation => ({
  ...displayOf(org, eventRef(receipt.id), receipt.title),
  occurredAt: receipt.occurred_at,
  ...(format === "detailed" ? { url: receipt.url } : {}),
});

export const RELATED_LIMIT = 6;
export const LINK_LIMIT = 24;

export const missing = new EntityNotFound({
  hint: "Use an entity reference returned by Ledger that this organization can see.",
});

export const requireFound = <A>(value: Option.Option<A>) =>
  Option.match(value, {
    onNone: () => Effect.fail(missing),
    onSome: Effect.succeed,
  });
