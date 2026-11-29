import {
  bestRank,
  labelRanker,
  MatchTier,
  withoutInfix,
} from "@avazal/schema/match";
import type {
  Suggestion,
  TokenSuggestion,
} from "@/chat/composer/mentions/autocomplete";
import type { Candidate } from "@/chat/composer/mentions/mention-candidates";

type Kind = Exclude<Suggestion["kind"], "emoji" | "command">;

const KINDS: readonly Kind[] = [
  "member",
  "group",
  "channel",
  "object",
  "run",
  "broadcast",
];

const CAP: Readonly<Record<Kind, number>> = {
  member: 6,
  group: 3,
  channel: 3,
  object: 4,
  run: 3,
  broadcast: 3,
};

const BROWSE_CAP: Readonly<Record<Kind, number>> = {
  ...CAP,
  member: 8,
  object: 0,
  broadcast: 0,
};

const SECTION_BIAS: Readonly<Record<Kind, number>> = {
  member: 1.5,
  group: 0.5,
  channel: 0,
  object: 0,
  run: 0,
  broadcast: 2,
};

const BAND_PENALTY = 0.5;

const PINNED: readonly Kind[] = ["broadcast", "member"];

const pinOf = (section: readonly Ranked[]) => {
  const top = section[0];
  const pin = top === undefined ? -1 : PINNED.indexOf(kindOf(top));
  return pin === -1 ? PINNED.length : pin;
};

interface Ranked extends Candidate {
  readonly label: string;
  readonly rank: MatchTier;
  readonly score: number;
}

const exact = (ranked: Ranked) => ranked.rank === MatchTier.exact;

const byRelevance = (left: Ranked, right: Ranked) =>
  Number(exact(right)) - Number(exact(left)) ||
  left.band - right.band ||
  right.score - left.score ||
  left.label.length - right.label.length ||
  left.label.localeCompare(right.label);

const kindOf = ({ suggestion }: Ranked) => suggestion.kind as Kind;

const sectionScore = (section: readonly Ranked[]) => {
  const top = section[0];
  return top === undefined
    ? Number.NEGATIVE_INFINITY
    : top.score + SECTION_BIAS[kindOf(top)] - BAND_PENALTY * top.band;
};

const scored = (candidate: Candidate, rank: MatchTier): Ranked => ({
  ...candidate,
  label: candidate.labels.find(Boolean) ?? "",
  rank,
  score: rank + candidate.boost,
});

const searched = (candidates: readonly Candidate[], query: string) => {
  const rank = labelRanker(query);
  return withoutInfix(
    candidates
      .map((candidate) => scored(candidate, bestRank(candidate.labels, rank)))
      .filter((ranked) =>
        ranked.suggestion.kind === "broadcast"
          ? exact(ranked)
          : ranked.rank > MatchTier.none
      )
  );
};

const sections = (
  ranked: readonly Ranked[],
  caps: Readonly<Record<Kind, number>>
) =>
  KINDS.map((kind) =>
    ranked
      .filter((entry) => kindOf(entry) === kind)
      .toSorted(byRelevance)
      .slice(0, caps[kind])
  ).filter((section) => section.length > 0);

const suggestionsOf = (ordered: readonly (readonly Ranked[])[]) =>
  ordered.flat().map(({ suggestion }) => suggestion);

export const rankMentions = (
  candidates: readonly Candidate[],
  query: string
): readonly TokenSuggestion[] =>
  query.trim() === ""
    ? suggestionsOf(
        sections(
          candidates.map((candidate) => scored(candidate, MatchTier.none)),
          BROWSE_CAP
        )
      )
    : suggestionsOf(
        sections(searched(candidates, query), CAP).toSorted(
          (left, right) =>
            pinOf(left) - pinOf(right) ||
            sectionScore(right) - sectionScore(left)
        )
      );
