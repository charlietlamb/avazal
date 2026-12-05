import { createHash } from "node:crypto";
import type { LinkInput } from "../../../src/links/link-input";
import { avazalSplitCorpus } from "../corpora/avazal/split";
import { conversationCorpus } from "../corpora/synthetic/conversations";
import { syntheticCorpus } from "../corpora/synthetic/corpus";
import { scenarioFamily } from "../corpora/synthetic/scenarios";
import { v2Arena } from "../corpora/v2/tier";
import { type World, worldOf } from "../corpus";
import { isSlack } from "../paired-context";
import { pairedSuite } from "../paired-suite";
import { sourcesOf } from "../regression-candidates";

export const TIERS = ["L0", "L1", "L2", "L3", "L4", "V2"] as const;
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

const L2_PER_FAMILY = 80;

const familyByGold = (world: World) => {
  const categories = new Map(
    world.set.workItems.map(({ id, category }) => [id, category])
  );
  const families = new Map(
    world.truth.links.map(({ fromSubject, workItem }) => [
      fromSubject,
      categories.get(workItem) ?? "unknown",
    ])
  );
  return ({ subject }: LinkInput) => families.get(subject) ?? "control";
};

const rank = (id: string) => createHash("sha256").update(id).digest("hex");

const stratified = (
  focals: readonly LinkInput[],
  familyOf: (focal: LinkInput) => string,
  perFamily: number
) =>
  [...Map.groupBy(focals, familyOf).values()]
    .flatMap((group) =>
      group
        .map((focal) => ({ focal, key: rank(focal.id) }))
        .sort((a, b) => a.key.localeCompare(b.key))
        .slice(0, perFamily)
        .map(({ focal }) => focal)
    )
    .sort((a, b) => a.seq - b.seq);

const focalsOf = (world: World) => [
  ...world.inputs.filter(isSlack),
  ...sourcesOf(world.inputs.filter((input) => !isSlack(input))),
];

const loaders: Partial<
  Record<Tier, (split: ArenaSplit) => Arena | Promise<Arena>>
> = {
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
  L2: (split) => {
    const world = worldOf(syntheticCorpus({ splits: [split], scale: 0.25 }));
    const familyOf = familyByGold(world);
    return {
      world,
      focals: stratified(focalsOf(world), familyOf, L2_PER_FAMILY),
      familyOf,
    };
  },
  L3: (split) => {
    const world = worldOf(conversationCorpus(split));
    return {
      world,
      focals: focalsOf(world),
      familyOf: familyByOrg(world, "negative"),
    };
  },
  L4: async (split) => {
    const world = worldOf(await avazalSplitCorpus(split));
    return { world, focals: focalsOf(world), familyOf: () => "avazal" };
  },
  V2: v2Arena,
};

export const arenaTier = async (tier: Tier, split: ArenaSplit) => {
  const load = loaders[tier];
  if (!load) {
    throw new Error(
      `Tier ${tier} is not available; available: ${Object.keys(loaders).join(", ")}`
    );
  }
  return await load(split);
};
