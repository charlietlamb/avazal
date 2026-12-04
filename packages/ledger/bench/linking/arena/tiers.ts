import type { LinkInput } from "../../../src/links/link-input";
import { scenarioFamily } from "../corpora/synthetic/scenarios";
import type { World } from "../corpus";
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

const loaders: Partial<Record<Tier, (split: ArenaSplit) => Arena>> = {
  L1: (split) => {
    const { world, messages } = pairedSuite(split);
    return {
      world,
      focals: [
        ...messages,
        ...sourcesOf(world.inputs.filter((input) => !isSlack(input))),
      ],
      familyOf: familyByOrg(world, "scenario"),
    };
  },
};

export const arenaTier = (tier: Tier, split: ArenaSplit) => {
  const load = loaders[tier];
  if (!load) {
    throw new Error(
      `Tier ${tier} is not available yet (L0, L2, L3 and the split-first L4 timeline land with the benchmark PR); available: ${Object.keys(loaders).join(", ")}`
    );
  }
  return load(split);
};
