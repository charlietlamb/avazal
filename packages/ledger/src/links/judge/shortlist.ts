import type { Signal } from "../model/rows";
import { lexical, meaning, type Similarity } from "./similarity";
import type { WorkDoc } from "./work-doc";

const HOUR = 3_600_000;
const FUSION = 60;
const CITED = 1;

type Kind = Signal["kind"];

const ALONE: ReadonlySet<Kind> = new Set([
  "lexical",
  "embedding",
  "conversation",
  "history",
]);

const FLOOR: Partial<Record<Kind, number>> = { lexical: 0.05, embedding: 0.2 };

export type Linked = ReadonlyMap<string, ReadonlyMap<string, number>>;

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

const gapOf = (a: WorkDoc, b: WorkDoc) =>
  Math.max(0, a.first - b.last, b.first - a.last);

interface Scoring {
  readonly lexical: Similarity;
  readonly linked: Linked;
  readonly meaning: Similarity;
  readonly source: WorkDoc;
}

const scorers: Record<
  Kind,
  (scoring: Scoring, signal: Signal) => (doc: WorkDoc) => number
> = {
  lexical: (scoring) => scoring.lexical,
  embedding: (scoring) => scoring.meaning,
  people:
    ({ source }) =>
    (doc) =>
      shared(source.people, doc.people),
  time:
    ({ source }) =>
    (doc) =>
      HOUR / (HOUR + gapOf(source, doc)),
  conversation: linkedBy,
  graph: linkedBy,
  history: linkedBy,
};

function linkedBy({ linked }: Scoring, signal: Signal) {
  return (doc: WorkDoc) => linked.get(signal.name)?.get(doc.subject) ?? 0;
}

const listOf = (scoring: Scoring, pool: readonly WorkDoc[], signal: Signal) => {
  const score = scorers[signal.kind](scoring, signal);
  const floor = FLOOR[signal.kind] ?? 0;
  return pool
    .filter((doc) => gapOf(scoring.source, doc) <= signal.hours * HOUR)
    .map((doc) => ({ doc, score: score(doc) }))
    .filter((item) => item.score > floor)
    .sort((a, b) => b.score - a.score)
    .slice(0, signal.limit)
    .map(({ doc }) => doc);
};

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
    kept,
    linked,
    signals,
    size,
  }: {
    readonly cited: ReadonlySet<string>;
    readonly kept: ReadonlySet<string>;
    readonly linked: Linked;
    readonly signals: readonly Signal[];
    readonly size: number;
  }
): { readonly best: number | undefined; readonly ranked: Ranked[] } => {
  const scoring = {
    source,
    linked,
    lexical: lexical(source, pool),
    meaning: meaning(source, pool),
  };
  const found = new Map<WorkDoc, { kinds: Kind[]; score: number }>();
  for (const signal of signals) {
    listOf(scoring, pool, signal).forEach((doc, rank) => {
      const entry = found.get(doc) ?? { kinds: [], score: 0 };
      found.set(doc, {
        kinds: [...entry.kinds, signal.kind],
        score: entry.score + 1 / (FUSION + rank + 1),
      });
    });
  }
  const numbers = numbersOf(source);
  const ranked = pool
    .map((doc) => {
      const isCited = cited.has(doc.subject) || numberedIn(numbers, doc);
      const { kinds, score } = found.get(doc) ?? { kinds: [], score: 0 };
      return {
        doc,
        cited: isCited,
        sharedPeople: shared(source.people, doc.people),
        score: score + (isCited ? CITED : 0),
        qualifies:
          isCited || kinds.length > 1 || kinds.some((kind) => ALONE.has(kind)),
      };
    })
    .sort((a, b) => b.score - a.score);
  const top = ranked.filter((item) => item.qualifies).slice(0, size);
  const shown = new Set(top.map(({ doc }) => doc.subject));
  return {
    best: ranked[0]?.score,
    ranked: [
      ...top,
      ...ranked
        .filter(({ doc }) => kept.has(doc.subject) && !shown.has(doc.subject))
        .slice(0, size),
    ].map(({ qualifies: _, ...item }) => item),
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
