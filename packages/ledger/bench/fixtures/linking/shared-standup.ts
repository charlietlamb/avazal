import { DAY, MINUTE } from "../fixture-topics";
import { rosterOf, slackOf } from "./hard-roster";
import { choose, fill, sample } from "./hard-sample";
import { postSlack } from "./hard-slack";
import { AREAS } from "./hard-world";
import { writerFor } from "./hard-writer";
import {
  END,
  type Facts,
  groupKey,
  HOUR,
  partnersOf,
  type SharedBuilt,
  sharedBuilt,
  turned,
} from "./shared-facts";
import { sharedBook } from "./shared-phrases";

const STANDUP_SEQ = 500_000;
const MAX_LAG_DAYS = 3;

const standupAt = (items: readonly Facts[], n: number) => {
  const from = Math.max(...items.map(({ createdAt }) => createdAt));
  const until = Math.min(
    Math.max(...items.map(({ closedAt }) => closedAt)),
    END
  );
  const day = Math.floor(from / DAY) * DAY;
  return Array.from({ length: MAX_LAG_DAYS + 1 }, (_, lag) => lag)
    .map((lag) => day + lag * DAY + 9 * HOUR + sample(n, 205, 90) * MINUTE)
    .find((at) => at > from && at < until);
};

const standupFor = (
  seed: Facts,
  pool: readonly Facts[]
): SharedBuilt | undefined => {
  const { n, world, split } = seed.plan;
  if (sample(n, 298, 10) !== 0) {
    return;
  }
  const partners = partnersOf(seed, pool, 2, 202, ({ createdAt }) =>
    Math.abs(createdAt - seed.createdAt)
  );
  const at = partners && standupAt([seed, ...partners], n);
  if (!(partners && at)) {
    return;
  }
  const items = [seed, ...partners];
  const [a, b, c] = turned(items, sample(n, 203, items.length)).map(
    ({ plan }) => plan.ticketKey
  );
  const roster = rosterOf(world.org);
  const write = writerFor(
    world.org,
    `hard-standup-${n.toString().padStart(4, "0")}`
  );
  const place = { team: world.slackTeam, channel: world.channels[AREAS] };
  const message = postSlack(write, place, {
    kind: "standup",
    at,
    seq: STANDUP_SEQ + n,
    author: slackOf(roster[sample(n, 204, roster.length)]),
    text: fill(choose(sharedBook(split).standups, n, 206), {
      a: a as string,
      b: b as string,
      c: c as string,
    }),
  });
  return sharedBuilt("standup", items, [message]);
};

export const standupsOf = (facts: readonly Facts[]): SharedBuilt[] =>
  [...Map.groupBy(facts, groupKey).values()].flatMap((group) =>
    group.flatMap((seed) => standupFor(seed, group) ?? [])
  );
