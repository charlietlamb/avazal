import { DAY, HOUR } from "../clock";
import { type Kit, say } from "./kit";
import { phrase } from "./lexicon";
import { converse } from "./thread";
import { makeWork, takeConcept } from "./work";

const BACKGROUND_ITEMS = 6;

export const negativeFamily = (kit: Kit, start: number, count: number) => {
  const { rng } = kit.org;
  const works = Array.from({ length: BACKGROUND_ITEMS }, (_, index) =>
    makeWork(
      kit,
      takeConcept(kit),
      start + index * DAY,
      "negative/background-work"
    )
  );
  const opened = Math.max(...works.map(({ openedAt }) => openedAt));
  for (let unit = 0; unit < count; unit++) {
    const at = opened + DAY + unit * 3 * HOUR + rng.range(0, 90) * 60_000;
    const near = rng.chance(0.5);
    const subject = rng.pick(works).concept;
    converse(
      kit,
      rng.pick(kit.channels),
      at,
      near
        ? [
            {
              text: say(kit, "ng-near", {
                obj: phrase(rng, subject, ["object"]),
              }),
            },
            { text: say(kit, "ng-near-reply") },
          ]
        : [
            { text: say(kit, "ng-chat") },
            { text: say(kit, "ng-reply") },
            { text: say(kit, "ng-reply") },
          ]
    );
  }
};
