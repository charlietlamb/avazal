import { DAY, HOUR } from "../clock";
import { type Kit, say } from "./kit";
import { phrase } from "./lexicon";
import { attach, converse, discuss } from "./thread";
import { makeWork, takeConcept } from "./work";

export const multiDayUnit = (kit: Kit, t: number) => {
  const { rng, people } = kit.org;
  const ALL = ["verb", "object", "qual"] as const;
  const main = makeWork(kit, takeConcept(kit), t, "multi-day/main");
  const rival = makeWork(
    kit,
    takeConcept(kit),
    t + rng.range(1, 6) * HOUR,
    "multi-day/rival",
    "concurrent"
  );
  const [poster, replier, bystander] = rng.shuffle(people);
  const channel = rng.pick(kit.channels);
  const day0 =
    Math.max(main.openedAt, rival.openedAt) + rng.range(1, 10) * HOUR;
  const original = converse(kit, channel, day0, [
    {
      by: poster,
      text: say(kit, "md-root", {
        key: main.key,
        plain: phrase(rng, main.concept, ALL),
      }),
    },
    { by: replier, text: say(kit, "md-reply") },
  ]);
  attach(main, original);
  discuss(kit, main, original, "key");
  const other = converse(kit, rng.pick(kit.channels), day0 + HOUR, [
    {
      by: bystander,
      text: say(kit, "md-root", {
        key: rival.key,
        plain: phrase(rng, rival.concept, ALL),
      }),
    },
    { by: replier, text: say(kit, "md-reply") },
  ]);
  attach(rival, other);
  discuss(kit, rival, other, "key");
  const followKinds = rng.shuffle(["md-late", "md-late-cue"]);
  for (const [index, kind] of [followKinds[0], "md-late-last"].entries()) {
    const at = day0 + (2 + index * 3) * DAY + rng.range(0, 8) * HOUR;
    const events = converse(kit, channel, at, [
      {
        by: poster,
        text: say(kit, kind as string, {
          obj: phrase(rng, main.concept, ["object"]),
        }),
      },
      { by: replier, text: say(kit, "md-late-reply") },
    ]);
    attach(main, events);
    discuss(kit, main, events, "follow-up-without-id");
  }
};
