import type { WorkDoc } from "./work-doc";

const STOP = new Set(
  "the a an and or to of in on for is it this that be with as at by from we i you are was were can will just not but so if do did has have had pr prs our us me my its fix fixed ok".split(
    " "
  )
);

const SEPARATOR = /[^a-z0-9]+/u;
const SUFFIX = /(?:ing|ies|ied|es|ed|s)$/u;
const STEM_MIN = 5;
const GRAM = 3;
const SCORED_CHARS = 3000;

const stem = (token: string) =>
  token.length >= STEM_MIN ? token.replace(SUFFIX, "") : token;

const wordsOf = (doc: WorkDoc) =>
  `${doc.title} ${doc.lines.join(" ")}`
    .slice(0, SCORED_CHARS)
    .toLowerCase()
    .split(SEPARATOR)
    .filter((token) => token.length > 2 && !STOP.has(token));

const bagOf = (doc: WorkDoc) => new Set(wordsOf(doc).map(stem));

const gramsOf = (doc: WorkDoc) =>
  new Set(
    wordsOf(doc).flatMap((word) => {
      const padded = `^${word}$`;
      return Array.from({ length: padded.length - GRAM + 1 }, (_, at) =>
        padded.slice(at, at + GRAM)
      );
    })
  );

const idfOf = (bags: readonly ReadonlySet<string>[]) => {
  const counts = new Map<string, number>();
  for (const words of bags) {
    for (const word of words) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return (word: string) =>
    Math.log((bags.length + 1) / ((counts.get(word) ?? 0) + 1)) + 1;
};

const cosine = (
  source: ReadonlySet<string>,
  target: ReadonlySet<string>,
  idf: (word: string) => number
) => {
  const weight = (words: Iterable<string>) =>
    [...words].reduce((sum, word) => sum + idf(word) ** 2, 0);
  const denominator = Math.sqrt(weight(source) * weight(target));
  return denominator === 0
    ? 0
    : weight([...source].filter((word) => target.has(word))) / denominator;
};

export type Similarity = (doc: WorkDoc) => number;

const similarity =
  (featuresOf: (doc: WorkDoc) => ReadonlySet<string>) =>
  (source: WorkDoc, pool: readonly WorkDoc[]): Similarity => {
    const own = featuresOf(source);
    const features = new Map(pool.map((doc) => [doc, featuresOf(doc)]));
    const idf = idfOf([own, ...features.values()]);
    return (doc) => cosine(own, features.get(doc) ?? featuresOf(doc), idf);
  };

export const lexical = similarity(bagOf);

export const meaning = similarity(gramsOf);
