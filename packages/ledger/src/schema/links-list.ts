import { Schema } from "effect";
import { RefTarget } from "./envelope";
import { EventId } from "./ids";
import { EvidenceQuote, Link, LinkWritten } from "./link";

export const MAX_EVENT_LINKS = 50;

export const WORK_LEVEL_REL = "about";

export const LinksQuery = Schema.Struct({ event: EventId });
export type LinksQuery = typeof LinksQuery.Type;

export const EventLink = Schema.Struct({
  ...Link.fields,
  evidence: Schema.Array(EvidenceQuote).pipe(Schema.maxItems(20)),
});
export type EventLink = typeof EventLink.Type;

export const EventLinks = Schema.Struct({
  items: Schema.Array(EventLink).pipe(Schema.maxItems(MAX_EVENT_LINKS)),
});
export type EventLinks = typeof EventLinks.Type;

export const LinkDecision = Schema.Literal("confirm", "reject", "undo");
export type LinkDecision = typeof LinkDecision.Type;

const decideFields = {
  from: RefTarget,
  to: RefTarget,
  rel: Link.fields.rel,
  decision: LinkDecision,
};

export const LinkDecide = Schema.Struct(decideFields).pipe(
  Schema.filter(
    ({ from, to }) => from !== to || "A link joins two different ends"
  )
);
export type LinkDecide = typeof LinkDecide.Type;

export const LinkDecided = Schema.Struct({
  ...decideFields,
  outcome: LinkWritten,
});
export type LinkDecided = typeof LinkDecided.Type;
