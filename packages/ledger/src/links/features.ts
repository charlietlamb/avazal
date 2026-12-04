import type { Candidate, Group } from "./candidates";

export const featureNames = [
  "bias",
  "titleCover",
  "bodyCover",
  "top",
  "margin",
  "number",
  "numberAmbiguity",
  "numberInFile",
  "explicit",
  "hedged",
  "question",
  "gap",
  "after",
  "closedBefore",
  "sharedPeople",
  "author",
  "ticket",
  "fromPr",
  "semantic",
  "semanticMargin",
] as const;
export type FeatureName = (typeof featureNames)[number];
export type Features = Readonly<Record<FeatureName, number>>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const lexicalScore = (candidate: Candidate) =>
  0.6 * candidate.titleCover + 0.4 * candidate.bodyCover;

const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  let count = 0;
  for (const value of a) {
    count += b.has(value) ? 1 : 0;
  }
  return count;
};

export const featuresOf = (group: Group, candidate: Candidate): Features => {
  const { source } = group;
  const target = candidate.target;
  const mine = lexicalScore(candidate);
  const best = Math.max(
    0,
    ...group.candidates.filter((other) => other !== candidate).map(lexicalScore)
  );
  const mention = candidate.mention;
  const closest = Math.max(
    0,
    ...group.candidates
      .filter((other) => other !== candidate)
      .map((other) => other.semantic)
  );
  const number = mention?.kind === "pr-number" ? 1 : 0;
  return {
    bias: 1,
    titleCover: candidate.titleCover,
    bodyCover: candidate.bodyCover,
    top: mine >= best && mine > 0 ? 1 : 0,
    margin: Math.max(-1, Math.min(1, mine - best)),
    number,
    numberAmbiguity: number ? Math.log(mention?.ambiguity ?? 1) : 0,
    numberInFile: number && mention?.inFile ? 1 : 0,
    explicit: mention && mention.kind !== "pr-number" ? 1 : 0,
    hedged: mention?.hedged ? 1 : 0,
    question: mention?.question ? 1 : 0,
    gap: Math.log1p(Math.abs(source.first - target.first) / HOUR) / 5,
    after: target.first > source.last + DAY ? 1 : 0,
    closedBefore:
      target.terminalAt !== undefined && target.terminalAt < source.first
        ? 1
        : 0,
    sharedPeople: Math.min(3, shared(source.people, target.people)) / 3,
    author: source.author && target.people.has(source.author) ? 1 : 0,
    ticket: group.kind === "ticket" ? 1 : 0,
    fromPr: source.kind === "pr" ? 1 : 0,
    semantic: candidate.semantic,
    semanticMargin: candidate.semantic > 0 ? candidate.semantic - closest : 0,
  };
};
