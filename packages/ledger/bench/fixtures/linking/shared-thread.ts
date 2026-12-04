import { MINUTE } from "../fixture-topics";
import { pullUrl } from "./hard-github";
import { rosterOf, slackOf } from "./hard-roster";
import { choose, fill, sample } from "./hard-sample";
import { postSlack, slackTs } from "./hard-slack";
import { AREAS } from "./hard-world";
import { writerFor } from "./hard-writer";
import {
  END,
  type Facts,
  groupKey,
  partnersOf,
  type SharedBuilt,
  sharedBuilt,
  turned,
} from "./shared-facts";
import { sharedBook } from "./shared-phrases";

const THREAD_SEQ = 600_000;

const rootAt = (items: readonly Facts[], n: number) => {
  const from = Math.max(...items.map(({ openedAt }) => openedAt));
  const until = Math.min(...items.map(({ merge }) => merge?.at ?? END));
  const at = from + (15 + sample(n, 213, 120)) * MINUTE;
  return at < until ? at : undefined;
};

const threadFor = (
  seed: Facts,
  pool: readonly Facts[]
): SharedBuilt | undefined => {
  const { n, world, split, area } = seed.plan;
  if (sample(n, 240, 18) !== 0) {
    return;
  }
  const partners = partnersOf(
    seed,
    pool.filter((other) => rootAt([seed, other], n) !== undefined),
    1,
    211,
    ({ openedAt }) => Math.abs(openedAt - seed.openedAt)
  );
  const at = partners && rootAt([seed, ...partners], n);
  if (!(partners && at)) {
    return;
  }
  const items = [seed, ...partners];
  const [a, b] = turned(items, sample(n, 212, items.length)).map(({ plan }) =>
    pullUrl(plan.pull)
  );
  const book = sharedBook(split);
  const roster = rosterOf(world.org);
  const author = roster[sample(n, 214, roster.length)];
  const others = roster.filter((person) => person !== author);
  const write = writerFor(
    world.org,
    `hard-thread-${n.toString().padStart(4, "0")}`
  );
  const place = { team: world.slackTeam, channel: world.channels[AREAS] };
  const seq = THREAD_SEQ + 4 * n;
  const root = postSlack(write, place, {
    kind: "thread-root",
    at,
    seq,
    author: slackOf(author),
    text: fill(choose(book.roots, n, 215), {
      a: a as string,
      b: b as string,
      area: world.areas[area] as string,
    }),
  });
  const rootTs = slackTs(at, seq);
  const gaps = Array.from(
    { length: 1 + sample(n, 216, 3) },
    (_, index) => 10 + sample(n, 217 + index, 230)
  );
  const times = gaps.map(
    (_, index) =>
      at +
      gaps.slice(0, index + 1).reduce((total, gap) => total + gap, 0) * MINUTE
  );
  if (times.some((time) => time > END)) {
    return;
  }
  const replies = times.map((time, index) =>
    postSlack(write, place, {
      kind: `thread-reply-${index}`,
      at: time,
      seq: seq + 1 + index,
      rootTs,
      author: slackOf(choose(others, n, 220 + index)),
      text: choose(book.replies, n, 224 + index),
    })
  );
  return sharedBuilt("multi-thread", items, [root, ...replies]);
};

export const multiThreadsOf = (facts: readonly Facts[]): SharedBuilt[] =>
  [...Map.groupBy(facts, groupKey).values()].flatMap((group) =>
    group.flatMap((seed) => threadFor(seed, group) ?? [])
  );
