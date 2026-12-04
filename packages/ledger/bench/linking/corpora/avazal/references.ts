import type { Snapshot } from "./snapshot-schema";

export type Phrase =
  | "stacked"
  | "follow-up"
  | "fixes"
  | "reverts"
  | "supersedes"
  | "see"
  | "cross-reference-only";

export interface Reference {
  readonly from: number;
  readonly phrase: Phrase;
  readonly to: number;
  readonly visible: boolean;
}

const phraseShapes: readonly (readonly [Phrase, RegExp])[] = [
  ["stacked", /\b(?:stack(?:ed|s)?\s+on|on\s+top\s+of|built\s+on)\W*$/iu],
  ["follow-up", /\bfollow[\s-]?ups?\s+(?:to|of|for|from)\W*$/iu],
  [
    "fixes",
    /\b(?:fix(?:es|ed)?|close[sd]?|resolve[sd]?)\W*(?:pr\s*|issue\s*)?$/iu,
  ],
  ["reverts", /\brevert(?:s|ed|ing)?\W*(?:pr\s*)?$/iu],
  ["supersedes", /\b(?:supersede[sd]?|replaces)\W*(?:pr\s*)?$/iu],
];

const numberShape =
  /(?:#|github\.com\/charlietlamb\/avazal\/(?:pull|issues)\/)(\d+)(?:[–-]#?(\d+))?(?![\dA-Za-z])/gu;
const LOOKBEHIND = 48;
const sentenceStart = /^[\s\S]*[\n.;]\s*(?=\S)/u;
const MAX_RANGE = 20;
export const phrasePriority: readonly Phrase[] = [
  "stacked",
  "follow-up",
  "fixes",
  "reverts",
  "supersedes",
  "see",
  "cross-reference-only",
];

const classify = (before: string): Phrase =>
  phraseShapes.find(([, shape]) => shape.test(before))?.[0] ?? "see";

const expand = (first: number, last: number | undefined) =>
  last && last > first && last - first <= MAX_RANGE
    ? Array.from({ length: last - first + 1 }, (_, offset) => first + offset)
    : [first];

const textReferences = (
  from: number,
  text: string,
  visible: boolean
): Reference[] =>
  [...text.matchAll(numberShape)].flatMap((match) => {
    const start = match.index ?? 0;
    const before = text
      .slice(Math.max(0, start - LOOKBEHIND), start)
      .replace(sentenceStart, "");
    const phrase = classify(before);
    return text.at(start - 1) === "&"
      ? []
      : expand(Number(match[1]), Number(match[2]) || undefined).map((to) => ({
          from,
          to,
          phrase,
          visible,
        }));
  });

const strongest = (left: Reference, right: Reference): Reference => ({
  ...left,
  visible: left.visible || right.visible,
  phrase:
    phrasePriority.indexOf(left.phrase) <= phrasePriority.indexOf(right.phrase)
      ? left.phrase
      : right.phrase,
});

export const snapshotReferences = ({ pullRequests }: Snapshot): Reference[] => {
  const known = new Set(pullRequests.map(({ number }) => number));
  const all = pullRequests.flatMap(
    ({ body, comments, commits, crossRefs, number }) => [
      ...textReferences(number, body, true),
      ...commits.flatMap(({ message }) =>
        textReferences(number, message, false)
      ),
      ...comments.flatMap((comment) =>
        textReferences(number, comment.body, false)
      ),
      ...crossRefs
        .filter(({ kind }) => kind === "cross-reference")
        .map(({ from, to }) => ({
          from,
          to,
          phrase: "cross-reference-only" as const,
          visible: false,
        })),
    ]
  );
  const merged = new Map<string, Reference>();
  for (const reference of all) {
    const key = `${reference.from}>${reference.to}`;
    const prior = merged.get(key);
    merged.set(key, prior ? strongest(prior, reference) : reference);
  }
  return [...merged.values()].filter(
    ({ from, to }) => known.has(to) && known.has(from) && to < from
  );
};
