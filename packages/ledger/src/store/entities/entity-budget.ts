import { Schema } from "effect";
import { clipText, fits, ITEM_BUDGET, tokensOf } from "../../api/budget";
import { type Entity, EntityView } from "../../schema/entities-get";

export const OMITTED =
  "Showing a bounded view. Open an individual link or search events for more.";

const MAX_STEPS = 64;
const MIN_TEXT = 200;

const encode = Schema.encodeSync(EntityView);

type Step = (view: EntityView) => EntityView | undefined;

const shrinkable = (key: string, value: unknown) =>
  Array.isArray(value)
    ? value.length > 0
    : key === "text" && typeof value === "string" && value.length > MIN_TEXT;

const halved = (value: unknown) =>
  Array.isArray(value)
    ? value.slice(0, Math.floor(value.length / 2))
    : clipText(
        String(value),
        Math.max(MIN_TEXT, Math.floor(String(value).length / 2))
      );

const compactEntity: Step = (view) => {
  const fields = Object.entries(view.entity);
  if (!fields.some(([key, value]) => shrinkable(key, value))) {
    return;
  }
  const entity = Object.fromEntries(
    fields.map(([key, value]) => [
      key,
      shrinkable(key, value) ? halved(value) : value,
    ])
  ) as Entity;
  return { ...view, entity };
};

const compactLargeEntity: Step = (view) =>
  tokensOf(encode(view).entity) > ITEM_BUDGET ? compactEntity(view) : undefined;

const fewerLinks: Step = ({ entity, links, evidence }) => {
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

const fewerEvidence: Step = ({ entity, links, evidence }) => {
  if (evidence.length === 0) {
    return;
  }
  const kept = evidence.slice(0, Math.floor(evidence.length / 2));
  return {
    entity:
      "evidence" in entity
        ? { ...entity, evidence: [...new Set(kept.map(({ ref }) => ref.id))] }
        : entity,
    links,
    evidence: kept,
  };
};

const STEPS: readonly Step[] = [
  compactLargeEntity,
  fewerLinks,
  fewerEvidence,
  compactEntity,
];

const smaller = (view: EntityView) =>
  STEPS.reduce<EntityView | undefined>(
    (found, step) => found ?? step(view),
    undefined
  );

const noted = (view: EntityView): EntityView => ({
  ...view,
  omitted: OMITTED,
});

export const withinBudget = (view: EntityView): EntityView => {
  if (fits(encode(view))) {
    return view;
  }
  let current = noted(view);
  for (let step = 0; step < MAX_STEPS; step++) {
    const next = smaller(current);
    if (next === undefined) {
      break;
    }
    current = noted(next);
    if (fits(encode(current))) {
      break;
    }
  }
  return current;
};
