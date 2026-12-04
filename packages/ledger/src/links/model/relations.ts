import type { RelationClass } from "../../schema/relation";
import type { LinkModel } from "./link-model";
import { memoOn } from "./memo";
import type { Relation } from "./rows";

export interface Named {
  readonly flipped: boolean;
  readonly relation: Relation;
}

export interface Canonical {
  readonly from: string;
  readonly rel: string;
  readonly to: string;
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

export const behaviourOf = (model: LinkModel, rel: string): RelationClass =>
  namedRelation(model, rel)?.relation.behaviour ?? "context";

export const canonical = (model: LinkModel, link: Canonical): Canonical => {
  const named = namedRelation(model, link.rel);
  if (named === undefined) {
    return link;
  }
  const rel = named.relation.name;
  return named.flipped
    ? { from: link.to, to: link.from, rel }
    : { from: link.from, to: link.to, rel };
};
