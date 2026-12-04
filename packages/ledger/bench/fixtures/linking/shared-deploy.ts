import { DAY, MINUTE } from "../fixture-topics";
import { pullUrl } from "./hard-github";
import { rosterOf } from "./hard-roster";
import { choose, fill, sample } from "./hard-sample";
import { writerFor } from "./hard-writer";
import {
  END,
  type Facts,
  type Merge,
  type SharedBuilt,
  sharedBuilt,
} from "./shared-facts";
import { type SharedPhrases, sharedBook } from "./shared-phrases";

const MIN_PULLS = 3;
const MAX_SPAN = 14 * DAY;
const DEPLOY_ID = 5000;

type Merged = Facts & { readonly merge: Merge };

const hasMerge = (facts: Facts): facts is Merged => facts.merge !== undefined;

const repoKey = ({ plan }: Facts) =>
  `${plan.world.org}:${plan.split}:${plan.pull.repo}`;

const releaseNote = (
  book: SharedPhrases,
  items: readonly Facts[],
  n: number
) => {
  const numbers = items.map(({ plan }) => `#${plan.pull.number}`);
  const urls = items.map(({ plan }) => pullUrl(plan.pull));
  const named = `${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;
  const [pool, lists] =
    sample(n, 235, 2) === 0
      ? ([book.lines, [named, urls.join(", ")]] as const)
      : ([
          book.blocks,
          [numbers.map((line) => `- ${line}`).join("\n"), urls.join("\n")],
        ] as const);
  return fill(choose(pool, n, 234), {
    count: String(items.length),
    list: choose(lists, n, 236),
  });
};

const deployFor = (items: readonly Merged[]): SharedBuilt | undefined => {
  const [first] = items as [Merged];
  const last = items.at(-1) as Merged;
  const { n, world, split, pull } = first.plan;
  const at = last.merge.at + (10 + sample(n, 232, 170)) * MINUTE;
  if (at > END) {
    return;
  }
  const roster = rosterOf(world.org);
  const write = writerFor(
    world.org,
    `hard-deploy-${n.toString().padStart(4, "0")}`
  );
  const event = write("deploy", "github", at, {
    type: "github.deployment.succeeded",
    subject: `github:${pull.repo}/deployments/${DEPLOY_ID + n}`,
    actor: roster[sample(n, 233, roster.length)].github,
    title: `Production deploy: ${pull.repo.split("/").at(-1)}`,
    text: releaseNote(sharedBook(split), items, n),
    data: { environment: "production", sha: last.merge.sha },
  });
  return sharedBuilt("deploy", items, [event]);
};

const releasesOf = (group: readonly Merged[]): SharedBuilt[] => {
  const merged = group.toSorted(
    (a, b) => a.merge.at - b.merge.at || a.plan.n - b.plan.n
  );
  const releases: SharedBuilt[] = [];
  let start = 0;
  while (start + MIN_PULLS <= merged.length) {
    const head = merged[start] as Merged;
    const items = merged.slice(start, start + 3 + sample(head.plan.n, 230, 3));
    const span = (items.at(-1) as Merged).merge.at - head.merge.at;
    const release =
      sample(head.plan.n, 231, 3) === 0 &&
      items.length >= MIN_PULLS &&
      span <= MAX_SPAN
        ? deployFor(items)
        : undefined;
    releases.push(...(release ? [release] : []));
    start += release ? items.length : 1;
  }
  return releases;
};

export const deploysOf = (facts: readonly Facts[]): SharedBuilt[] =>
  [...Map.groupBy(facts.filter(hasMerge), repoKey).values()].flatMap(
    releasesOf
  );
