import type { Arena } from "../arena/tiers";
import { adjudications, devGold } from "../corpora/synthetic/dev-adjudication";

type World = Arena["world"];

export const adjudicate = (world: World): World => {
  const added = adjudications
    .filter(({ verdict }) => verdict === "required" || verdict === "promote")
    .map(({ from, to, rel = "refs" }) => {
      const [workItem = to] = world.truth.itemsOf(from);
      return {
        from,
        fromSubject: from,
        source: from,
        to,
        rel,
        cls: "adjudicated",
        evidence: "adjudicated",
        workItem,
      };
    });
  return {
    ...world,
    truth: {
      ...world.truth,
      links: [
        ...world.truth.links.filter(({ fromSubject, to }) =>
          devGold.keeps(fromSubject, to)
        ),
        ...added,
      ],
      neutral: devGold.neutral,
      workOnly: devGold.workOnly,
    },
  };
};
