import type { SearchQuery } from "@avazal/contracts/search/query";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENCY_DAYS = 30;
const SATURATION = 1.2;
const LENGTH_NORM = 0.75;
const AFFINITY_CEILING = 50;

const WEIGHT = {
  match: 1,
  recency: 1,
  own: 0.5,
  author: 0.6,
  conversation: 0.6,
  pinned: 0.4,
  reactions: 0.15,
  replies: 0.1,
} as const;

export interface RankInput {
  readonly authorAffinity: number;
  readonly conversationAffinity: number;
  readonly own: boolean;
  readonly pinned: boolean;
  readonly reactions: number;
  readonly replies: number;
  readonly sentAt: Date;
  readonly tokens: readonly string[];
}

const termMatchers = (query: SearchQuery) => [
  ...[
    ...new Set([
      ...query.words,
      ...query.phrases.flatMap((phrase) => phrase.words),
    ]),
  ].map((word) => (token: string) => token === word),
  ...query.prefixes.map(
    (prefix) => (token: string) => token.startsWith(prefix)
  ),
];

const matchScore = (
  tokens: readonly string[],
  matchers: readonly ((token: string) => boolean)[],
  averageLength: number
) => {
  const norm = 1 - LENGTH_NORM + (LENGTH_NORM * tokens.length) / averageLength;
  return matchers.reduce((score, matches) => {
    const frequency = tokens.filter(matches).length;
    return (
      score + (frequency * (SATURATION + 1)) / (frequency + SATURATION * norm)
    );
  }, 0);
};

const affinity = (count: number) =>
  Math.log1p(Math.min(count, AFFINITY_CEILING)) / Math.log1p(AFFINITY_CEILING);

const relevance = (hit: RankInput, match: number, newest: Date): number => {
  const ageDays = Math.max(0, newest.getTime() - hit.sentAt.getTime()) / DAY_MS;
  return (
    WEIGHT.match * match +
    WEIGHT.recency / (1 + ageDays / RECENCY_DAYS) +
    (hit.own ? WEIGHT.own : 0) +
    WEIGHT.author * affinity(hit.authorAffinity) +
    WEIGHT.conversation * affinity(hit.conversationAffinity) +
    (hit.pinned ? WEIGHT.pinned : 0) +
    WEIGHT.reactions * Math.log2(1 + hit.reactions) +
    WEIGHT.replies * Math.log2(1 + hit.replies)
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
  const averageLength =
    Math.max(
      1,
      hits.reduce((total, hit) => total + hit.tokens.length, 0)
    ) / Math.max(1, hits.length);
  const matchers = termMatchers(query);
  return hits
    .map((hit) => ({
      hit,
      score: relevance(
        hit,
        matchScore(hit.tokens, matchers, averageLength),
        newest
      ),
    }))
    .toSorted(
      (left, right) =>
        right.score - left.score ||
        right.hit.sentAt.getTime() - left.hit.sentAt.getTime()
    )
    .map(({ hit }) => hit);
};
