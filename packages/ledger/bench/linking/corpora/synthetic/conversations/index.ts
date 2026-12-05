import type { Corpus } from "../../../corpus";
import { actorTruths } from "../roster";
import { configOf, FAMILIES, type Family, SPANS } from "./config";
import { idFreeUnit } from "./id-free";
import { itemsOf, type Kit, makeKit } from "./kit";
import { multiDayUnit } from "./multi-day";
import { negativeFamily } from "./negative";
import { pivotUnit } from "./pivot";
import { releaseUnit } from "./release";
import { spreadUnit } from "./spread";

const HOUR = 3_600_000;

const UNITS: Record<
  Exclude<Family, "negative">,
  (kit: Kit, t: number) => void
> = {
  "thread-spread": spreadUnit,
  "subject-pivot": pivotUnit,
  "multi-day": multiDayUnit,
  "id-free": idFreeUnit,
  release: releaseUnit,
};

const order = (a: string, b: string) => Number(a > b) - Number(a < b);

export const conversationCorpus = (split: "dev" | "test"): Corpus => {
  const config = configOf(split);
  const kits = FAMILIES.map((family, index) => {
    const kit = makeKit(config, index);
    const count = config.counts[family];
    if (family === "negative") {
      negativeFamily(kit, config.start, count);
      return kit;
    }
    for (let unit = 0; unit < count; unit++) {
      UNITS[family](
        kit,
        config.start + unit * SPANS[family] + kit.org.rng.range(0, 20) * HOUR
      );
    }
    return kit;
  });
  const events = kits.flatMap((kit) => kit.events);
  const people = kits.flatMap((kit) => kit.org.people);
  const actors = new Set(events.map(({ input }) => input.actor));
  return {
    name: `conversations-${split}`,
    events: events.sort(
      (a, b) =>
        order(a.input.occurredAt, b.input.occurredAt) ||
        order(a.input.idempotencyKey, b.input.idempotencyKey)
    ),
    links: kits.flatMap((kit) => kit.links),
    shared: kits.flatMap((kit) => kit.shared),
    workItems: kits.flatMap(itemsOf),
    people: people.map(({ truth }) => truth),
    actors: actorTruths(people).filter(({ actor }) => actors.has(actor)),
  };
};
