import { requireConfirmOptIn } from "../../confirm/opt-in";
import type { Corpus } from "../../corpus";
import { ITEM_START, WINDOW_SPAN } from "./clock";
import { BUILDERS, PLAN } from "./decoys";
import { addNoise } from "./noise";
import { makeOrg } from "./orgs";
import { actorTruths } from "./roster";
import { addDeploys, addStandups } from "./shared";
import { SPLITS, type SyntheticSplit } from "./splits";
import type { Org, Out } from "./types";

const NOISE_RATIO = 0.45;
const HELD_OUT: ReadonlySet<SyntheticSplit> = new Set(["confirm", "sealed"]);

const order = (a: string, b: string) => Number(a > b) - Number(a < b);

const populate = (org: Org, out: Out, orgs: readonly Org[], count: number) => {
  const when = () => ITEM_START + org.rng.int(WINDOW_SPAN);
  for (let index = 0; index < count; index++) {
    BUILDERS[org.rng.weighted(PLAN)](org, out, when(), orgs);
  }
  for (let index = 0; index < Math.round(count * NOISE_RATIO); index++) {
    addNoise(org, out, when(), index % 2 === 0);
  }
  addStandups(org, out);
  addDeploys(org, out);
};

export const syntheticCorpus = ({
  scale = 1,
  splits = ["dev", "test"],
  name = "synthetic",
  extend,
}: {
  scale?: number;
  splits?: readonly SyntheticSplit[];
  name?: string;
  extend?: (org: Org, out: Out) => void;
} = {}): Corpus => {
  for (const split of splits) {
    if (HELD_OUT.has(split)) {
      requireConfirmOptIn(`the ${split} split`);
    }
  }
  const out: Out = { events: [], items: [], links: [], shared: [] };
  const orgs = splits.flatMap((split) => {
    const { names, primaries } = SPLITS[split];
    const group = names.map((_, index) => makeOrg(split, index));
    for (const org of group) {
      populate(org, out, group, Math.round((primaries * scale) / group.length));
      extend?.(org, out);
    }
    return group;
  });
  const people = orgs.flatMap((org) => org.people);
  const actors = new Set(out.events.map(({ input }) => input.actor));
  return {
    name,
    events: out.events.sort(
      (a, b) =>
        order(a.input.occurredAt, b.input.occurredAt) ||
        order(a.input.idempotencyKey, b.input.idempotencyKey)
    ),
    links: out.links,
    shared: out.shared,
    workItems: out.items,
    people: people.map(({ truth }) => truth),
    actors: actorTruths(people).filter(({ actor }) => actors.has(actor)),
  };
};
