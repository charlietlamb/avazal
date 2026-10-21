import type { Strength } from "@avazal/schema/contacts";

export interface SearchCandidate {
  readonly address: string;
  readonly hidden: boolean;
  readonly id: string;
  readonly lastInteractionAt: Date | null;
  readonly name: string | null;
  readonly strength: Strength;
}

export const SEARCH_LIMIT = 8;

const WHITESPACE = /\s+/;

const STRENGTH_ORDER: Record<Strength, number> = {
  strong: 0,
  good: 1,
  weak: 2,
  none: 3,
};

const tierOf = (query: string, candidate: SearchCandidate) => {
  const address = candidate.address.toLowerCase();
  const name = candidate.name?.toLowerCase() ?? "";
  if (address === query) {
    return 0;
  }
  if (address.startsWith(query)) {
    return 1;
  }
  if (name.startsWith(query)) {
    return 2;
  }
  return name.split(WHITESPACE).some((word) => word.startsWith(query))
    ? 3
    : null;
};

const recency = (candidate: SearchCandidate) =>
  candidate.lastInteractionAt?.getTime() ?? Number.NEGATIVE_INFINITY;

export const rankContacts = (
  rawQuery: string,
  candidates: readonly SearchCandidate[]
): readonly SearchCandidate[] => {
  const query = rawQuery.trim().toLowerCase();
  if (query === "") {
    return [];
  }
  const best = new Map<string, { candidate: SearchCandidate; tier: number }>();
  for (const candidate of candidates) {
    const tier = candidate.hidden ? null : tierOf(query, candidate);
    const seen = best.get(candidate.id);
    if (tier !== null && (seen === undefined || tier < seen.tier)) {
      best.set(candidate.id, { candidate, tier });
    }
  }
  return [...best.values()]
    .sort(
      (left, right) =>
        left.tier - right.tier ||
        STRENGTH_ORDER[left.candidate.strength] -
          STRENGTH_ORDER[right.candidate.strength] ||
        recency(right.candidate) - recency(left.candidate)
    )
    .slice(0, SEARCH_LIMIT)
    .map(({ candidate }) => candidate);
};
