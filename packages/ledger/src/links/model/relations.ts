import type { RelationClass } from "../../schema/relation";
import type { LinkModel } from "./link-model";
import { memoOn } from "./memo";
import type { Relation } from "./rows";

export interface Named {
  readonly flipped: boolean;
  readonly relation: Relation;
}

interface Canonical<End extends string> {
  readonly from: End;
  readonly rel: string;
  readonly to: End;
}

const indexOf = memoOn(
  (model: LinkModel) =>
    new Map<string, Named>(
      model.relations.flatMap((relation) => [
        ...[relation.name, ...relation.aliases].map(
          (name) => [name, { relation, flipped: false }] as const
        ),
        ...relation.inverseAliases.map(
          (name) => [name, { relation, flipped: true }] as const
        ),
      ])
    )
);

const namedRelation = (model: LinkModel, rel: string) =>
  indexOf(model).get(rel);

export const classTable = memoOn((model: LinkModel) =>
  [...indexOf(model)].map(
    ([name, { relation }]) => [name, relation.behaviour] as const
  )
);

export const behaviourOf = (model: LinkModel, rel: string): RelationClass =>
  namedRelation(model, rel)?.relation.behaviour ?? "context";

export const canonical = <End extends string, L extends Canonical<End>>(
  model: LinkModel,
  link: L
): L => {
  const named = namedRelation(model, link.rel);
  if (named === undefined) {
    return link;
  }
  const rel = named.relation.name;
  return named.flipped
    ? { ...link, from: link.to, to: link.from, rel }
    : { ...link, rel };
};
