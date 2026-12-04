import { Schema } from "effect";
import type { LedgerEvent } from "../../src/event";

const Assertion = Schema.Struct({
  op: Schema.Literal("assert", "retract"),
  key: Schema.optional(Schema.String),
  from: Schema.String,
  to: Schema.String,
  rel: Schema.String,
  tier: Schema.Literal("extracted", "inferred", "confirmed", "rejected"),
  confidence: Schema.Number.pipe(Schema.between(0, 1)),
  method: Schema.String,
  linkerVersion: Schema.String,
  evidence: Schema.Array(Schema.Unknown),
  decidedBy: Schema.optional(Schema.NullOr(Schema.String)),
});

export const LinkerResult = Schema.Struct({
  assertions: Schema.Array(Assertion),
  decisions: Schema.optional(Schema.Unknown),
  usage: Schema.optional(Schema.Unknown),
  identity: Schema.optional(Schema.Unknown),
  calls: Schema.optional(Schema.Unknown),
  groups: Schema.optional(Schema.Number),
  invalidProducerRows: Schema.optional(Schema.Number),
});

export const modeNames = ["deterministic", "scoring", "fake", "jev"] as const;

export type Mode = (typeof modeNames)[number];
export type Assertion = typeof Assertion.Type;
export type LinkerResult = typeof LinkerResult.Type;
export type CandidateEvent = LedgerEvent;

export interface Member {
  readonly actorKeys: readonly string[];
  readonly displayName: string;
  readonly personId: string;
  readonly verifiedEmails: readonly string[];
}

export interface LinkerInput {
  readonly events: readonly CandidateEvent[];
  readonly orgId: string;
  readonly context: readonly CandidateEvent[];
  readonly members: readonly Member[];
  readonly mode: Mode;
}
