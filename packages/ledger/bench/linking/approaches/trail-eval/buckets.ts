import type { LinkDecision } from "../../arena/contract";
import type { GoldLink } from "../../arena/event-score";

export const BUCKETS = [
  "fp-nolink",
  "invisible-gold",
  "shortlist-miss",
  "abstained",
  "wrong-item",
  "wrong-relation",
  "wrong-sibling",
  "partial-miss",
] as const;
export type Bucket = (typeof BUCKETS)[number];

export const bucketOf = (
  gold: readonly GoldLink[],
  decisions: readonly LinkDecision[],
  itemsOf: (subject: string) => ReadonlySet<string>,
  visible: (subject: string) => boolean
): Bucket => {
  if (gold.length === 0) {
    return "fp-nolink";
  }
  if (gold.some(({ to }) => !visible(to))) {
    return "invisible-gold";
  }
  const live = decisions.filter(({ abstain }) => !abstain);
  const goldItems = new Set(gold.map(({ workItem }) => workItem));
  const inGold = ({ target }: LinkDecision) =>
    [...itemsOf(target)].some((item) => goldItems.has(item));
  if (live.length === 0) {
    const seen = new Set(decisions.map(({ target }) => target));
    return gold.some(({ to }) => seen.has(to)) ? "abstained" : "shortlist-miss";
  }
  if (live.some((decision) => !inGold(decision))) {
    return "wrong-item";
  }
  const goldRels = new Set(gold.map(({ rel }) => rel));
  if (live.some(({ relation }) => !goldRels.has(relation))) {
    return "wrong-relation";
  }
  const goldTargets = new Set(gold.map(({ to }) => to));
  return live.some(
    ({ level, target }) => level === "exact" && !goldTargets.has(target)
  )
    ? "wrong-sibling"
    : "partial-miss";
};
