import { orgId } from "../fixture-event";
import type { Plan } from "./hard-plan";
import type { DecoyKind, HardWorkItem } from "./hard-set";

export const describeDecoy = (
  plan: Plan,
  suffix: string,
  decoyKind: DecoyKind,
  anchors: HardWorkItem["anchors"]
): Omit<HardWorkItem, "events" | "subjects"> => ({
  id: `${plan.id}-decoy-${suffix}`,
  orgId: orgId(plan.world.org),
  split: plan.split,
  category: plan.category,
  decoy: true,
  lookalikeOf: plan.id,
  decoyKind,
  anchors,
});

export const nextQualifier = ({ book, qualifier }: Plan) =>
  book.qualifiers[
    (book.qualifiers.indexOf(qualifier) + 1) % book.qualifiers.length
  ] as Plan["qualifier"];
