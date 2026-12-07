import { Either, Schema } from "effect";
import { Text } from "../../schema/text";
import {
  Cue,
  JoinKey,
  Noul,
  PATTERN_FLAGS,
  Pattern,
  Producer,
  Relation,
  Role,
  Signal,
} from "./rows";
import { Rule } from "./rule";

const LinkModelRows = Schema.Struct({
  version: Text(40).pipe(Schema.pattern(/^[a-z0-9][a-z0-9._-]*$/)),
  relations: Schema.Array(Relation),
  roles: Schema.Array(Role),
  producers: Schema.Array(Producer),
  patterns: Schema.Array(Pattern),
  keys: Schema.Array(JoinKey),
  cues: Schema.Array(Cue),
  signals: Schema.Array(Signal),
  nouls: Schema.Array(Noul),
  rules: Schema.Array(Rule),
});
type LinkModelRows = typeof LinkModelRows.Type;

const known = (
  names: readonly string[] | undefined,
  set: ReadonlySet<string>
) => (names ?? []).every((name) => set.has(name));

const compiles = (regex: string) =>
  Either.isRight(Either.try(() => new RegExp(regex, PATTERN_FLAGS)));

const relationNames = (model: LinkModelRows) =>
  model.relations.flatMap((relation) => [
    relation.name,
    ...relation.aliases,
    ...relation.inverseAliases,
  ]);

const referenceProblem = (model: LinkModelRows): string | undefined => {
  const roles = new Set([
    "any",
    "anchor",
    ...model.roles.map((role) => role.name),
  ]);
  const rels = new Set(model.relations.map((relation) => relation.name));
  const keys = new Set(model.keys.map((key) => key.name));
  const evidence = new Set(
    [...model.cues, ...model.patterns].map((row) => row.name)
  );
  const names = relationNames(model);
  const context = new Set(
    model.relations
      .filter((relation) => relation.behaviour === "context")
      .map((relation) => relation.name)
  );
  const rulesOk = model.rules.every(
    (rule) =>
      known(rule.from, roles) &&
      known(rule.to, roles) &&
      known(rule.key, keys) &&
      known(rule.given, evidence) &&
      known(rule.cue === undefined ? [] : [rule.cue], evidence) &&
      (rule.rel === undefined || rels.has(rule.rel)) &&
      (rule.kind !== "reference" ||
        (rule.rel !== undefined && context.has(rule.rel))) &&
      Object.keys(rule.bars ?? {}).every((rel) => rels.has(rel))
  );
  const keysOk = model.keys.every(
    (key) =>
      roles.has(key.owner) &&
      known(key.from, roles) &&
      (key.after === undefined ||
        model.keys.some(
          (other) => other.name === key.after && other.after === undefined
        ))
  );
  const signalsOk = model.signals.every((signal) => known(signal.via, rels));
  if (!(rulesOk && keysOk && signalsOk)) {
    return "Every rule, key and signal names rows that exist, and a reference rule writes a context relation";
  }
  if (new Set(names).size !== names.length) {
    return "Every relation name and alias resolves to one relation";
  }
  if (
    !model.relations.every((relation) =>
      relation.inverseAliases.includes(relation.inverse)
    )
  ) {
    return "Every relation's inverse is one of its inverse aliases";
  }
  if (!model.patterns.every((pattern) => compiles(pattern.regex))) {
    return "Every pattern compiles as a regular expression";
  }
  return;
};

const spreadProblem = (model: LinkModelRows): string | undefined => {
  const shared = new Set(
    model.relations
      .filter((relation) => relation.behaviour === "shared")
      .map((relation) => relation.name)
  );
  const spreadOk = model.rules.every(
    (rule) =>
      !rule.spread?.includes("many") ||
      (rule.rel !== undefined && shared.has(rule.rel))
  );
  return spreadOk
    ? undefined
    : "Only a rule with a fixed `shared` relation may match `spread: many`, so a multi-work event never clusters";
};

export class LinkModel extends Schema.Class<LinkModel>("LinkModel")(
  LinkModelRows.pipe(
    Schema.filter(
      (model) => spreadProblem(model) ?? referenceProblem(model) ?? true
    )
  )
) {}
