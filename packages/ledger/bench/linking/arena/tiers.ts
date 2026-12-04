import type { LinkInput } from "../../../src/links/link-input";

import { scenarioFamily } from "../corpora/synthetic/scenarios";
import { type World, worldOf } from "../corpus";
import { isSlack } from "../paired-context";
import { pairedSuite } from "../paired-suite";
import { sourcesOf } from "../regression-candidates";

export const TIERS = ["L0", "L1", "L2", "L3", "L4"] as const;
export type Tier = (typeof TIERS)[number];
export const SPLITS = ["dev", "test"] as const;
export type ArenaSplit = (typeof SPLITS)[number];

export interface Arena {
  readonly familyOf: (focal: LinkInput) => string;
  readonly focals: readonly LinkInput[];
  readonly world: World;
}

const githubSources = (world: World) =>
  sourcesOf(world.inputs.filter((input) => !isSlack(input)));

const familyByOrg = (world: World, fallback: string) => {
  const families = new Map(
    world.set.workItems.map(({ orgId, category }) => [
      orgId,
      scenarioFamily(category),
    ])
  );
  return ({ organizationId }: LinkInput) =>
    families.get(organizationId) ?? fallback;
};

const loaders: Partial<Record<Tier, (split: ArenaSplit) => Promise<Arena>>> = {
  L1: (split) => {
    const { world, messages } = pairedSuite(split);
    return Promise.resolve({
      world,
      focals: [...messages, ...githubSources(world)],
      familyOf: familyByOrg(world, "scenario"),
    });
  },
  L4: async (split) => {
    const full = worldOf(
      await (await import("../corpora/avazal/corpus")).avazalCorpus()
    );
    const inSplit = (subject: string) => {
      const of = full.truth.splitOf(subject);
      return of === undefined || of === split;
    };
    const world = {
      ...full,
      inputs: full.inputs.filter(({ subject }) => inSplit(subject)),
      truth: {
        ...full.truth,
        links: full.truth.links.filter(({ source }) => inSplit(source)),
      },
    };
    const labelled = ({ subject }: LinkInput) =>
      world.truth.splitOf(subject) === split;
    return {
      world,
      focals: [
        ...world.inputs.filter((input) => isSlack(input) && labelled(input)),
        ...githubSources(world).filter(labelled),
      ],
      familyOf: () => "avazal-history",
    };
  },
};

export const arenaTier = (tier: Tier, split: ArenaSplit) => {
  const load = loaders[tier];
  if (!load) {
    throw new Error(
      `Tier ${tier} has no fixtures yet; available: ${Object.keys(loaders).join(", ")}`
    );
  }
  return load(split);
};
