import { type MatchProfile, type PairScore, pairScore } from "./pair-score";

export interface Pair extends PairScore {
  readonly left: string;
  readonly right: string;
}

export const scoredPairs = (profiles: readonly MatchProfile[]) =>
  profiles.flatMap((left, index) =>
    profiles.slice(index + 1).flatMap((right): Pair[] => {
      const score = pairScore(left, right);
      return score ? [{ ...score, left: left.actor, right: right.actor }] : [];
    })
  );

export const clustersOf = (pairs: readonly Pair[]) => {
  const parent = new Map<string, string>();
  const root = (actor: string): string => {
    const up = parent.get(actor) ?? actor;
    return up === actor ? actor : root(up);
  };
  for (const { left, right } of pairs) {
    const [a, b] = [root(left), root(right)].toSorted();
    if (a !== b) {
      parent.set(b, a);
    }
  }
  const actors = new Set(pairs.flatMap(({ left, right }) => [left, right]));
  return [...Map.groupBy(actors, root).values()];
};

export const bestPair = (pairs: readonly Pair[], actor: string) =>
  pairs
    .filter((pair) => pair.left === actor || pair.right === actor)
    .reduce<Pair | undefined>(
      (top, pair) =>
        top === undefined || pair.confidence > top.confidence ? pair : top,
      undefined
    );
