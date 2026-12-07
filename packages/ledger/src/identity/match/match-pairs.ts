import { MATCH_RULES } from "./match-rules";
import {
  type MatchProfile,
  type PairScore,
  pairScore,
  providerOf,
} from "./pair-score";
import { photoDistance } from "./photo-print";

export interface Pair extends PairScore {
  readonly left: string;
  readonly right: string;
}

const NEAR = Math.max(...MATCH_RULES.photo.map(({ within }) => within));

const isShared = (
  { actor, photo }: MatchProfile,
  profiles: readonly MatchProfile[]
) => {
  const providers = profiles
    .filter(
      (other) =>
        other.actor !== actor &&
        photo !== undefined &&
        other.photo !== undefined &&
        photoDistance(photo, other.photo) <= NEAR
    )
    .map((other) => providerOf(other.actor));
  return (
    providers.includes(providerOf(actor)) ||
    new Set(providers).size < providers.length
  );
};

const personalPhotos = (profiles: readonly MatchProfile[]) =>
  profiles.map(({ photo, ...rest }) =>
    isShared({ photo, ...rest }, profiles) ? rest : { photo, ...rest }
  );

export const scoredPairs = (all: readonly MatchProfile[]) =>
  personalPhotos(all).flatMap((left, index, profiles) =>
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
