import { HOUR } from "../clock";
import { type Kit, say } from "./kit";
import { phrase } from "./lexicon";
import { attach, converse, discuss } from "./thread";
import { makeWork, takeConcept } from "./work";

const ALL = ["verb", "object", "qual"] as const;

export const pivotUnit = (kit: Kit, t: number) => {
  const { rng, people } = kit.org;
  const first = makeWork(kit, takeConcept(kit), t, "subject-pivot/before");
  const second = makeWork(
    kit,
    takeConcept(kit),
    t + rng.range(1, 8) * HOUR,
    "subject-pivot/after"
  );
  const [asker, other] = rng.shuffle(people);
  const start =
    Math.max(first.openedAt, second.openedAt) + rng.range(2, 40) * HOUR;
  const events = converse(kit, rng.pick(kit.channels), start, [
    {
      by: asker,
      text: say(kit, "pv-a", { plain: phrase(rng, first.concept, ALL) }),
    },
    { by: other, text: say(kit, "pv-a2", { first: first.owner.first }) },
    {
      by: asker,
      text: say(kit, "pv-turn", { plain: phrase(rng, second.concept, ALL) }),
    },
    {
      by: other,
      text: say(kit, "pv-b1", { qual: phrase(rng, second.concept, ["qual"]) }),
    },
    { by: asker, text: say(kit, "pv-b2", { first: second.owner.first }) },
    { by: other, text: say(kit, "pv-end") },
  ]);
  attach(first, events.slice(0, 2));
  discuss(kit, first, events.slice(0, 2), "before-pivot");
  attach(second, events.slice(2));
  discuss(kit, second, events.slice(2), "after-pivot");
};
