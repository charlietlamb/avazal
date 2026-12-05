import { HOUR } from "../clock";
import { type Kit, say } from "./kit";
import { phrase } from "./lexicon";
import { attach, converse, discuss } from "./thread";
import { makeWork, takeConcept, takeSibling } from "./work";

const ALL = ["verb", "object", "qual"] as const;

export const idFreeUnit = (kit: Kit, t: number) => {
  const { rng, people } = kit.org;
  const concept = takeConcept(kit);
  const works = rng.shuffle([
    makeWork(kit, concept, t, "id-free/target"),
    makeWork(
      kit,
      takeSibling(kit, concept, "qual"),
      t + rng.range(1, 6) * HOUR,
      "id-free/sibling",
      "shared-verb-and-object"
    ),
    makeWork(
      kit,
      takeSibling(kit, concept, "verb"),
      t + rng.range(1, 6) * HOUR,
      "id-free/sibling",
      "shared-object-and-qualifier"
    ),
  ]);
  const target = works.find(({ concept: c }) => c === concept);
  if (!target) {
    throw new Error("target work missing");
  }
  const [asker, replier] = rng.shuffle(
    people.filter((person) => person !== target.owner)
  );
  const start =
    Math.max(...works.map(({ openedAt }) => openedAt)) +
    rng.range(2, 60) * HOUR;
  const events = converse(kit, rng.pick(kit.channels), start, [
    {
      by: asker,
      text: say(kit, "pp-root", { plain: phrase(rng, concept, ALL) }),
    },
    {
      by: replier,
      text: say(kit, "pp-reply", { qual: phrase(rng, concept, ["qual"]) }),
    },
  ]);
  attach(target, events);
  discuss(kit, target, events, "paraphrase");
};
