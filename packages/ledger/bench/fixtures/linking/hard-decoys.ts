import { hedgeDecoy } from "./decoy-hedge";
import { prNumberDecoy } from "./decoy-pr-number";
import { threadDecoy } from "./decoy-thread";
import { ticketDecoy } from "./decoy-ticket";
import type { Built } from "./hard-built";
import type { ItemEvents } from "./hard-item-events";
import type { Plan } from "./hard-plan";
import { sample } from "./hard-sample";
import type { Shape } from "./hard-shape";

export const decoysFor = (
  plan: Plan,
  shape: Shape,
  parts: ItemEvents
): Built[] => {
  const { category, n } = plan;
  const wanted: readonly (readonly [boolean, () => Built])[] = [
    [category === "caption-pr", () => prNumberDecoy(plan, shape)],
    [category === "paraphrase-ticket", () => ticketDecoy(plan, shape)],
    [
      category === "no-evidence" ||
        (category === "long-thread" && sample(n, 90, 100) < 25),
      () => threadDecoy(plan, shape),
    ],
    [
      (category === "explicit-url" || category === "closing-key") &&
        sample(n, 91, 100) < 20,
      () => hedgeDecoy(plan, shape, parts),
    ],
  ];
  return wanted.filter(([include]) => include).map(([, build]) => build());
};
