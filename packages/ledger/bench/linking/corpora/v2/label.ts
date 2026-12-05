import { Schema } from "effect";
import type { CorpusRel } from "../../corpus";
import { Stratum } from "./spec";

const GoldRel: Schema.Schema<CorpusRel> = Schema.Literal(
  "discusses",
  "implements",
  "touches",
  "refs",
  "child_of",
  "ships",
  "contains"
);

export const GoldEdge = Schema.Struct({ to: Schema.String, rel: GoldRel });
export type GoldEdge = typeof GoldEdge.Type;

const LabelSource = Schema.Literal(
  "structural",
  "generator",
  "generator+llm",
  "adjudicated"
);

export const Label = Schema.Struct({
  focal: Schema.String,
  stratum: Stratum,
  cluster: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  links: Schema.Array(GoldEdge),
  source: LabelSource,
  confidence: Schema.Number.pipe(Schema.between(0, 1)),
  status: Schema.Literal("gold", "disputed", "invalid"),
  note: Schema.optional(Schema.String),
});
export type Label = typeof Label.Type;

export const verdictOf = (links: readonly GoldEdge[]) =>
  links.length > 0 ? ("link" as const) : ("none" as const);
