import { Schema } from "effect";
import { Rel, RelationClass } from "../../schema/relation";
import { Text } from "../../schema/text";

export const EvidenceKind = Schema.Literal(
  "asserted",
  "structure",
  "reference",
  "similarity",
  "judgement",
  "decision"
);
export type EvidenceKind = typeof EvidenceKind.Type;

export const RuleStatus = Schema.Literal("candidate", "context");
export const Author = Schema.Literal("owner", "human", "agent");
export type Author = typeof Author.Type;
export const Level = Schema.Literal("work", "exact");
export type Level = typeof Level.Type;
export const Question = Schema.Literal("relation", "choice", "any");
export const Names = Schema.Literal("none", "one", "many");
export type Names = typeof Names.Type;
export const Spread = Schema.Literal("one", "many");
export type Spread = typeof Spread.Type;
const SignalKind = Schema.Literal(
  "conversation",
  "lexical",
  "embedding",
  "time",
  "people",
  "graph",
  "history"
);
const PatternScope = Schema.Literal("exact", "keyspace", "repo");

export const Name = Text(40).pipe(Schema.pattern(/^[a-z][a-z0-9_-]*$/));
export const NameList = Schema.Array(Name).pipe(Schema.maxItems(20));
const Paths = Schema.Array(Text(80)).pipe(Schema.maxItems(20));
export const Probability = Schema.Number.pipe(Schema.between(0, 1));

export const Provenance = Schema.Struct({
  producer: Name,
  field: Text(80),
  author: Author,
  signed: Schema.Boolean,
  owns: Schema.Boolean,
});
export type Provenance = typeof Provenance.Type;

export const Relation = Schema.Struct({
  name: Rel,
  behaviour: RelationClass,
  inverse: Rel,
  aliases: Schema.Array(Rel).pipe(Schema.maxItems(10)),
  inverseAliases: Schema.Array(Rel).pipe(Schema.maxItems(10)),
  description: Text(300),
  choosable: Schema.Boolean,
});
export type Relation = typeof Relation.Type;

const Field = Schema.Struct({ path: Text(80), author: Author });

export const Role = Schema.Struct({
  name: Name,
  subject: Text(200),
  anchor: Schema.Boolean,
  fields: Schema.Array(Field).pipe(Schema.maxItems(30)),
});
export type Role = typeof Role.Type;

export const Producer = Schema.Struct({ name: Name, signed: Schema.Boolean });

export const Signal = Schema.Struct({
  name: Name,
  kind: SignalKind,
  hours: Schema.Int.pipe(Schema.between(1, 2160)),
  via: Schema.optional(Schema.Array(Rel).pipe(Schema.maxItems(10))),
  limit: Schema.Int.pipe(Schema.between(1, 20)),
});
export type Signal = typeof Signal.Type;

export const Noul = Schema.Struct({
  name: Name,
  question: Text(200),
  companion: Schema.Boolean,
});

export const Calibration = Schema.Struct({
  method: Schema.Literal("platt"),
  a: Schema.Number,
  b: Schema.Number,
  producer: Text(80),
  split: Text(80),
  n: Schema.Int.pipe(Schema.positive()),
});
export type Calibration = typeof Calibration.Type;

export const PATTERN_FLAGS = "gu";

export const Pattern = Schema.Struct({
  name: Name,
  regex: Text(500),
  subject: Text(200),
  scope: PatternScope,
  fields: Schema.optional(Paths),
});
export type Pattern = typeof Pattern.Type;

export const JoinKey = Schema.Struct({
  name: Name,
  owner: Name,
  claim: Paths,
  match: Paths,
  from: NameList,
  unique: Schema.Boolean,
  same: NameList,
  live: Schema.Boolean,
  within: Schema.optional(Schema.Int.pipe(Schema.between(1, 86_400))),
  unless: Schema.optional(Paths),
  earliest: Schema.optional(Schema.Boolean),
  after: Schema.optional(Name),
}).pipe(
  Schema.filter(
    (key) =>
      (key.claim.length > 0 && key.claim.length === key.match.length) ||
      "A join key claims at least one field and matches each claimed field"
  )
);
export type JoinKey = typeof JoinKey.Type;

export const Cue = Schema.Struct({
  name: Name,
  words: Schema.Array(Text(40)).pipe(Schema.maxItems(50)),
});
export type Cue = typeof Cue.Type;
