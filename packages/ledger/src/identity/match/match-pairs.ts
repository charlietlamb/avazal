import { Effect } from "effect";
import { yieldToLoop } from "../../store/yield-to-loop";
import { MATCH_RULES } from "./match-rules";
import { holdsName } from "./name-match";
import {
  type MatchProfile,
  type PairScore,
  pairScore,
  providerOf,
  type UniqueName,
} from "./pair-score";
import { photoDistance } from "./photo-print";

export interface Pair extends PairScore {
  readonly left: string;
  readonly right: string;
}

const NEAR = Math.max(...MATCH_RULES.photo.map(({ within }) => within));
const PROFILES_PER_SLICE = 2;

const mapInSlices = <A, B>(
  values: readonly A[],
  map: (value: A, index: number) => B
) =>
  Effect.gen(function* () {
    const out: B[] = [];
    for (const [index, value] of values.entries()) {
      if (index > 0 && index % PROFILES_PER_SLICE === 0) {
        yield* yieldToLoop;
      }
      out.push(map(value, index));
    }
    return out;
  });

const isShared = (
  { actor, photo }: MatchProfile,
  profiles: readonly MatchProfile[]
) => {
  if (photo === undefined) {
    return false;
  }
  const providers = profiles
    .filter(
      (other) =>
        other.actor !== actor &&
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
  mapInSlices(profiles, ({ photo, ...rest }) =>
    isShared({ photo, ...rest }, profiles) ? rest : { photo, ...rest }
  );

const uniqueIn = (profiles: readonly MatchProfile[]): UniqueName => {
  const holders = new Map<string, number>();
  const count = (provider: string, key: string) => {
    const cacheKey = `${provider} ${key}`;
    const known = holders.get(cacheKey);
    if (known !== undefined) {
      return known;
    }
    const found = profiles.filter(
      (other) =>
        providerOf(other.actor) === provider && holdsName(other.names, key)
    ).length;
    holders.set(cacheKey, found);
    return found;
  };
  return (key, left, right) =>
    [left, right].every((side) => count(providerOf(side.actor), key) === 1);
};

export const scoredPairs = (all: readonly MatchProfile[]) =>
  Effect.gen(function* () {
    const unique = uniqueIn(all);
    const profiles = yield* personalPhotos(all);
    const rows = yield* mapInSlices(profiles, (left, index) => {
      const pairs: Pair[] = [];
      for (let i = index + 1; i < profiles.length; i++) {
        const right = profiles[i];
        const score = pairScore(left, right, unique);
        if (score) {
          pairs.push({ ...score, left: left.actor, right: right.actor });
        }
      }
      return pairs;
    });
    return rows.flat();
  });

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
