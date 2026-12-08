import { fits, ITEM_BUDGET, tokensOf } from "../../api/budget";
import type { EntityView } from "../../schema/entities-get";

export const OMITTED =
  "Showing a bounded view. Open an individual link or search events for more.";

const fewerMembers = (view: EntityView): EntityView | undefined => {
  const { entity } = view;
  if (
    !("members" in entity) ||
    entity.members.length === 0 ||
    tokensOf(entity) <= ITEM_BUDGET
  ) {
    return;
  }
  const members = entity.members.slice(
    0,
    Math.floor(entity.members.length / 2)
  );
  return { ...view, entity: { ...entity, members } };
};

const fewerLinks = ({ entity, links, evidence }: EntityView) => {
  if (links.length === 0) {
    return;
  }
  const dropped = links.at(-1)?.ref.id;
  return {
    entity,
    links: links.slice(0, -1),
    evidence: evidence.filter((item) => item.forLink?.id !== dropped),
  };
};

const fewerEvidence = ({ entity, links, evidence }: EntityView) => {
  if (evidence.length === 0) {
    return;
  }
  const kept = evidence.slice(0, -1);
  return {
    entity:
      "evidence" in entity
        ? { ...entity, evidence: [...new Set(kept.map(({ ref }) => ref.id))] }
        : entity,
    links,
    evidence: kept,
  };
};

const smaller = (view: EntityView): EntityView | undefined =>
  fewerMembers(view) ?? fewerLinks(view) ?? fewerEvidence(view);

export const withinBudget = (view: EntityView): EntityView => {
  let current = view;
  while (!fits(current)) {
    const next = smaller(current);
    if (next === undefined) {
      return { ...current, omitted: OMITTED };
    }
    current = { ...next, omitted: OMITTED };
  }
  return current;
};
