import { createHash } from "node:crypto";
import { Schema } from "effect";
import { LedgerEvent, Ref } from "../../src/event";

export const ProjectionRevision = LedgerEvent.fields.seq;

const LinkTier = Schema.Literal(
  "asserted",
  "verified",
  "extracted",
  "inferred",
  "confirmed",
  "rejected"
);
const LinkFields = {
  from: Ref.fields.to,
  to: Ref.fields.to,
  rel: Ref.fields.rel,
  tier: LinkTier,
  op: Schema.Literal("assert", "retract"),
  confidence: Schema.optional(Schema.Number.pipe(Schema.between(0, 1))),
  method: Schema.optional(Schema.String),
  linkerVersion: Schema.optional(Schema.String),
  evidence: Schema.optional(Schema.Array(Schema.Unknown)),
  decidedBy: Schema.optional(Schema.Unknown),
};

export const projectionKey = (...parts: readonly string[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");

const LinkWrite = Schema.Struct({
  ...LinkFields,
  key: Schema.optional(
    Schema.String.pipe(Schema.pattern(/^(?:[0-9a-f]{32}|[0-9a-f]{64})$/u))
  ),
}).pipe(
  Schema.filter(
    ({ key, from, to, rel }) =>
      key === undefined || projectionKey(from, to, rel).startsWith(key),
    { message: () => "Link key must match the endpoints and relation" }
  )
);
export const LinkWrites = Schema.Array(LinkWrite);
export type LinkWrite = typeof LinkWrite.Type;

const LinkRecord = Schema.Struct({
  ...LinkFields,
  key: Schema.String.pipe(Schema.pattern(/^[0-9a-f]{64}$/u)),
  active: Schema.Boolean,
  revision: ProjectionRevision,
});
export const LinkRecords = Schema.Array(LinkRecord);
export type LinkRecord = typeof LinkRecord.Type;

export const ProjectedEvent = LedgerEvent.pick(
  "id",
  "seq",
  "subject",
  "type",
  "occurredAt"
).pipe(
  Schema.extend(Schema.Struct({ status: Schema.optional(Schema.String) }))
);
export const ProjectedEvents = Schema.Array(ProjectedEvent);
export type ProjectedEvent = typeof ProjectedEvent.Type;

export const makeLinkRecord = (
  write: LinkWrite,
  revision: number
): LinkRecord => ({
  ...write,
  key: projectionKey(write.from, write.to, write.rel),
  active: write.op === "assert" && write.tier !== "rejected",
  revision,
});

export const isHumanLink = ({ tier }: LinkRecord) =>
  tier === "confirmed" || tier === "rejected";

export const isTrustedLink = ({ active, tier }: LinkRecord) =>
  active && tier !== "inferred" && tier !== "rejected";
