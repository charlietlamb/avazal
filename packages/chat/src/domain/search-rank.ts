import type { SearchQuery } from "@avazal/schema/search-query";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENCY_DAYS = 30;
const OWN_BOOST = 0.5;

export interface RankInput {
  readonly own: boolean;
  readonly sentAt: Date;
  readonly tokens: readonly string[];
}

const termFrequency = (tokens: readonly string[], query: SearchQuery) => {
  const words = new Set([
    ...query.words,
    ...query.phrases.flatMap((phrase) => phrase.words),
  ]);
  return tokens.filter(
    (token) =>
      words.has(token) ||
      query.prefixes.some((prefix) => token.startsWith(prefix))
  ).length;
};

const relevance = (
  hit: RankInput,
  query: SearchQuery,
  newest: Date
): number => {
  const ageDays = Math.max(0, newest.getTime() - hit.sentAt.getTime()) / DAY_MS;
  return (
    Math.log2(1 + termFrequency(hit.tokens, query)) +
    1 / (1 + ageDays / RECENCY_DAYS) +
    (hit.own ? OWN_BOOST : 0)
  );
};

export const rankByRelevance = <A extends RankInput>(
  hits: readonly A[],
  query: SearchQuery
): A[] => {
  const newest = hits.reduce(
    (latest, hit) => (hit.sentAt > latest ? hit.sentAt : latest),
    new Date(0)
  );
  return hits
    .map((hit) => ({ hit, score: relevance(hit, query, newest) }))
    .toSorted(
      (left, right) =>
        right.score - left.score ||
        right.hit.sentAt.getTime() - left.hit.sentAt.getTime()
    )
    .map(({ hit }) => hit);
};
