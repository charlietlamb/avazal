import { HOUR } from "../clock";
import { type Kit, say } from "./kit";
import { phrase } from "./lexicon";
import { attach, converse, discuss } from "./thread";
import { makeWork, takeConcept, takeSibling } from "./work";

export const spreadUnit = (kit: Kit, t: number) => {
  const { rng, people } = kit.org;
  const concept = takeConcept(kit);
  const target = makeWork(kit, concept, t, "thread-spread/target");
  const sibling = makeWork(
    kit,
    takeSibling(kit, concept, "qual"),
    t + rng.range(1, 6) * HOUR,
    "thread-spread/sibling",
    "sibling"
  );
  const [asker, second, third] = rng.shuffle(people);
  const start =
    Math.max(target.openedAt, sibling.openedAt) + rng.range(2, 40) * HOUR;
  const events = converse(kit, rng.pick(kit.channels), start, [
    {
      by: asker,
      text: say(kit, "sp-root", {
        verb: phrase(rng, concept, ["verb"]),
        obj: phrase(rng, concept, ["object"]),
      }),
    },
    {
      by: second,
      text: say(kit, "sp-qual", { qual: phrase(rng, concept, ["qual"]) }),
    },
    { by: third, text: say(kit, "sp-owner", { first: target.owner.first }) },
    { by: asker, text: say(kit, "sp-end") },
  ]);
  attach(target, events);
  discuss(kit, target, events.slice(1), "spread-across-replies");
};
