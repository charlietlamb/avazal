import { FIXTURE_AS_OF, type FixtureEvent, orgId } from "../fixture-event";
import { DAY, MINUTE } from "../fixture-topics";
import type { Built } from "./hard-built";
import type { Plan } from "./hard-plan";
import { sample } from "./hard-sample";
import type { HardShared, SharedKind } from "./hard-set";

export const HOUR = 60 * MINUTE;
export const END = Date.parse(FIXTURE_AS_OF);

export interface Merge {
  readonly at: number;
  readonly sha: string;
}

export interface Facts {
  readonly closedAt: number;
  readonly createdAt: number;
  readonly merge?: Merge;
  readonly openedAt: number;
  readonly plan: Plan;
}

export interface SharedBuilt {
  readonly events: FixtureEvent[];
  readonly shared: HardShared;
}

const at = ({ input }: FixtureEvent) => Date.parse(input.occurredAt);

export const factsOf = (plan: Plan, { events }: Built): Facts => {
  const ofType = (type: string) =>
    events.filter(({ input }) => input.type === type);
  const [created] = ofType("linear.issue.created") as [FixtureEvent];
  const [opened] = ofType("github.pull_request.opened") as [FixtureEvent];
  const [merged] = ofType("github.pull_request.merged");
  const done = ofType("linear.issue.updated").find(
    ({ input }) => input.data?.state === "Done"
  );
  return {
    plan,
    createdAt: at(created),
    openedAt: at(opened),
    closedAt: done ? at(done) : Number.POSITIVE_INFINITY,
    ...(merged
      ? {
          merge: {
            at: at(merged),
            sha: String(merged.input.data?.mergeCommitSha),
          },
        }
      : {}),
  };
};

export const groupKey = ({ plan }: Facts) => `${plan.world.org}:${plan.split}`;

const RANK_SPREAD = 1_000_000;
const DAY_PENALTY = 100_000;

export const partnersOf = (
  seed: Facts,
  pool: readonly Facts[],
  count: number,
  salt: number,
  apart: (other: Facts) => number
): Facts[] | undefined => {
  const rank = (other: Facts) =>
    sample(seed.plan.n * 4096 + other.plan.n, salt, RANK_SPREAD) +
    (apart(other) / DAY) * DAY_PENALTY;
  const candidates = pool.filter((other) => other !== seed);
  return candidates.length < count
    ? undefined
    : candidates.toSorted((a, b) => rank(a) - rank(b)).slice(0, count);
};

export const turned = <Item>(items: readonly Item[], by: number): Item[] =>
  items.map((_, index) => items[(index + by) % items.length] as Item);

export const sharedBuilt = (
  kind: SharedKind,
  items: readonly Facts[],
  events: FixtureEvent[]
): SharedBuilt => {
  const [first] = items as [Facts];
  const [root] = events as [FixtureEvent];
  return {
    events,
    shared: {
      kind,
      subject: root.input.subject,
      items: items.map(({ plan }) => plan.id),
      orgId: orgId(first.plan.world.org),
      split: first.plan.split,
      events: events.map(({ input }) => input.idempotencyKey),
    },
  };
};
