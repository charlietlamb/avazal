import type { WorkDoc } from "./work-doc";

const DAY = 86_400_000;
const STOP = new Set(
  "the a an and or to of in on for is it this that be with as at by from we i you are was were can will just not but so if do did has have had pr prs our us me my its fix fixed ok".split(
    " "
  )
);

const SEPARATOR = /[^a-z0-9]+/u;
const SUFFIX = /(?:ing|ies|ied|es|ed|s)$/u;
const STEM_MIN = 5;

const stem = (token: string) =>
  token.length >= STEM_MIN ? token.replace(SUFFIX, "") : token;

const tokensOf = (text: string) =>
  text
    .toLowerCase()
    .split(SEPARATOR)
    .filter((token) => token.length > 2 && !STOP.has(token))
    .map(stem);

const SCORED_CHARS = 3000;

const bag = (doc: WorkDoc) =>
  new Set(
    tokensOf(`${doc.title} ${doc.lines.join(" ")}`.slice(0, SCORED_CHARS))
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

const overlap = (
  source: ReadonlySet<string>,
  target: ReadonlySet<string>,
  idf: (word: string) => number
) => {
  const weight = (words: ReadonlySet<string>) =>
    [...words].reduce((sum, word) => sum + idf(word) ** 2, 0);
  const shared = [...source].filter((word) => target.has(word));
  const denominator = Math.sqrt(weight(source) * weight(target));
  return denominator === 0
    ? 0
    : shared.reduce((sum, word) => sum + idf(word) ** 2, 0) / denominator;
};

const NUMBER = /(?:^|[^\w/])#(\d+)\b/gu;
const NUMBERED = /\/(?:pull|issues)\/(\d+)$/u;

const numbersOf = (doc: WorkDoc) =>
  new Set(
    [doc.title, ...doc.lines].flatMap((line) =>
      [...line.matchAll(NUMBER)].map((match) => match[1])
    )
  );

const numberedIn = (numbers: ReadonlySet<string | undefined>, doc: WorkDoc) =>
  numbers.has(NUMBERED.exec(doc.subject)?.[1]);

const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  [...a].filter((value) => b.has(value)).length;

export interface Ranked {
  readonly cited: boolean;
  readonly doc: WorkDoc;
  readonly score: number;
  readonly sharedPeople: number;
}

export const shortlist = (
  source: WorkDoc,
  pool: readonly WorkDoc[],
  {
    cited,
    kept = new Set(),
    size,
  }: {
    readonly cited: ReadonlySet<string>;
    readonly kept?: ReadonlySet<string>;
    readonly size: number;
  }
): { readonly best: number | undefined; readonly ranked: Ranked[] } => {
  const bags = pool.map(bag);
  const words = bag(source);
  const idf = idfOf([words, ...bags]);
  const numbers = numbersOf(source);
  const ranked = pool
    .map((doc, index) => {
      const people = shared(source.people, doc.people);
      const gap = Math.abs(source.first - doc.first) / DAY;
      const isCited = cited.has(doc.subject) || numberedIn(numbers, doc);
      return {
        doc,
        cited: isCited,
        sharedPeople: people,
        score:
          3 * overlap(words, bags[index] as ReadonlySet<string>, idf) +
          (isCited ? 5 : 0) +
          (people > 0 ? 0.3 : 0) +
          0.3 * Math.exp(-gap / 7),
      };
    })
    .sort((a, b) => b.score - a.score);
  const top = ranked
    .filter((item) => item.cited || item.score > 0.45)
    .slice(0, size);
  const shown = new Set(top.map(({ doc }) => doc.subject));
  return {
    best: ranked[0]?.score,
    ranked: [
      ...top,
      ...ranked
        .filter(({ doc }) => kept.has(doc.subject) && !shown.has(doc.subject))
        .slice(0, size),
    ],
  };
};

export const askedOf = (
  ranked: readonly Ranked[],
  standing: ReadonlySet<string>,
  candidates: readonly WorkDoc[]
) => {
  const present = new Set(candidates.map(({ subject }) => subject));
  return new Set([
    ...ranked.map(({ doc }) => doc.subject),
    ...[...standing].filter((subject) => !present.has(subject)),
  ]);
};
