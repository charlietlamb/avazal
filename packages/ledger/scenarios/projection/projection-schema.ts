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
  "rejected",
  "human"
);
export const LinkWrite = Schema.Struct({
  from: Ref.fields.to,
  to: Ref.fields.to,
  rel: Ref.fields.rel,
  tier: LinkTier,
  active: Schema.optional(Schema.Boolean),
  op: Schema.optional(Schema.Literal("assert", "retract")),
  confidence: Schema.optional(Schema.Number.pipe(Schema.between(0, 1))),
  method: Schema.optional(Schema.String),
  linkerVersion: Schema.optional(Schema.String),
  evidence: Schema.optional(Schema.Array(Schema.Unknown)),
  decidedBy: Schema.optional(Schema.Unknown),
});
export type LinkWrite = typeof LinkWrite.Type;

const LinkRecord = LinkWrite.pipe(
  Schema.extend(
    Schema.Struct({
      key: Schema.String.pipe(Schema.pattern(/^[0-9a-f]{64}$/u)),
      active: Schema.Boolean,
      revision: ProjectionRevision,
    })
  )
);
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

export const projectionKey = (...parts: readonly string[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");

export const makeLinkRecord = (
  { from, to, rel, tier, active, op, ...metadata }: LinkWrite,
  revision: number
): LinkRecord => {
  const enabled = tier !== "rejected" && op !== "retract" && (active ?? true);
  return {
    ...metadata,
    from,
    to,
    rel,
    tier,
    key: projectionKey(from, to, rel),
    active: enabled,
    op: enabled ? "assert" : "retract",
    revision,
  };
};

export const isHumanLink = ({ tier }: LinkRecord) =>
  tier === "human" || tier === "confirmed" || tier === "rejected";

export const isTrustedLink = ({ active, tier }: LinkRecord) =>
  active && tier !== "inferred" && tier !== "rejected";
