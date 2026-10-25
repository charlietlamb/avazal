import {
  AUTHORS,
  CHANNELS,
  type CorpusMessage,
  DIRECT,
  fold,
  pick,
  type Random,
} from "./search-parity-corpus";

export type QueryKind =
  | "word"
  | "multi-word"
  | "prefix"
  | "phrase"
  | "exclusion"
  | "compound"
  | "from"
  | "in"
  | "has-link"
  | "date"
  | "filters-only";

interface ReferencePhrase {
  readonly prefixLast: boolean;
  readonly words: readonly string[];
}

export interface ReferenceQuery {
  readonly excluded: readonly string[];
  readonly link: boolean;
  readonly phrases: readonly ReferencePhrase[];
  readonly prefixes: readonly string[];
  readonly words: readonly string[];
}

interface QueryFilters {
  readonly after?: Date;
  readonly before?: Date;
  readonly from?: string;
  readonly has?: "link";
  readonly in?: string;
}

export interface ParityQuery {
  readonly filters: QueryFilters;
  readonly kind: QueryKind;
  readonly reference: ReferenceQuery;
  readonly text: string;
}

const NOTHING: ReferenceQuery = {
  words: [],
  prefixes: [],
  phrases: [],
  excluded: [],
  link: false,
};

const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const COMPOUND_TOKENS = [
  "follow-up",
  "E-MAIL",
  "state-of-the-art",
  "sign-off",
  "maya.lin@acme.com",
  "bob+ops@northwind.io",
  "docs.acme.com",
  "github.com/acme/harbor",
  "v1.2.3",
  "O'Brien",
  "don't",
  "Ｈａｒｂｏｒ",
];
const COMPOUND_PREFIXES = ["follow-u*", "state-of*", "maya.li*", "re-ru*"];

const singleWords = (message: CorpusMessage) =>
  message.text
    .split(" ")
    .map((token) => token.replace(EDGE_PUNCTUATION, ""))
    .filter((token) => fold(token).length === 1);

const typedForm = (random: Random, token: string) => {
  const roll = random();
  if (roll < 0.2) {
    return token.toUpperCase();
  }
  if (roll < 0.35) {
    return token.normalize("NFD").replace(/\p{M}/gu, "");
  }
  return token;
};

const wordFrom = (random: Random, corpus: readonly CorpusMessage[]) => {
  for (;;) {
    const words = singleWords(pick(random, corpus));
    if (words.length > 0) {
      return pick(random, words);
    }
  }
};

const folded = (token: string) => fold(token)[0] ?? "";

const wordQuery = (random: Random, corpus: readonly CorpusMessage[]) => {
  const typed = typedForm(random, wordFrom(random, corpus));
  return { text: typed, reference: { ...NOTHING, words: [folded(typed)] } };
};

const multiWordQuery = (random: Random, corpus: readonly CorpusMessage[]) => {
  const words = singleWords(pick(random, corpus));
  const count = 2 + Math.floor(random() * 2);
  const chosen = Array.from({ length: count }, () =>
    words.length > 0 ? pick(random, words) : wordFrom(random, corpus)
  ).map((token) => typedForm(random, token));
  return {
    text: chosen.join(" "),
    reference: { ...NOTHING, words: [...new Set(chosen.map(folded))] },
  };
};

const prefixQuery = (random: Random, corpus: readonly CorpusMessage[]) => {
  for (;;) {
    const word = folded(wordFrom(random, corpus));
    const letters = Array.from(word);
    if (letters.length >= 3) {
      const length = 2 + Math.floor(random() * (letters.length - 1));
      const prefix = letters.slice(0, length).join("");
      return {
        text: `${typedForm(random, prefix)}*`,
        reference: { ...NOTHING, prefixes: [prefix] },
      };
    }
  }
};

const phraseQuery = (random: Random, corpus: readonly CorpusMessage[]) => {
  for (;;) {
    const tokens = pick(random, corpus).text.split(" ");
    const length = 2 + Math.floor(random() * 2);
    const start = Math.floor(random() * Math.max(1, tokens.length - length));
    const run = tokens
      .slice(start, start + length)
      .map((token) => token.replace(EDGE_PUNCTUATION, ""));
    if (
      run.length === length &&
      run.every((token) => fold(token).length === 1)
    ) {
      const words = run.map(folded);
      return {
        text: `"${run.map((token) => typedForm(random, token)).join(" ")}"`,
        reference: {
          ...NOTHING,
          words,
          phrases: [{ words, prefixLast: false }],
        },
      };
    }
  }
};

const exclusionQuery = (random: Random, corpus: readonly CorpusMessage[]) => {
  const words = singleWords(pick(random, corpus));
  const kept =
    words.length > 0 ? pick(random, words) : wordFrom(random, corpus);
  const dropped =
    random() < 0.5 && words.length > 1
      ? pick(random, words)
      : wordFrom(random, corpus);
  if (folded(dropped) === folded(kept)) {
    return wordQuery(random, corpus);
  }
  return {
    text: `${typedForm(random, kept)} -${typedForm(random, dropped)}`,
    reference: {
      ...NOTHING,
      words: [folded(kept)],
      excluded: [folded(dropped)],
    },
  };
};

const compoundQuery = (random: Random) => {
  if (random() < 0.3) {
    const typed = pick(random, COMPOUND_PREFIXES);
    const words = fold(typed);
    return {
      text: typed,
      reference: {
        ...NOTHING,
        words: words.slice(0, -1),
        prefixes: words.slice(-1),
        phrases: [{ words, prefixLast: true }],
      },
    };
  }
  const typed = pick(random, COMPOUND_TOKENS);
  const words = fold(typed);
  return {
    text: typed,
    reference: {
      ...NOTHING,
      words,
      phrases: words.length > 1 ? [{ words, prefixLast: false }] : [],
    },
  };
};

const START = Date.parse("2025-01-01T00:00:00Z");
const SPAN = 5200 * 1_860_000;

const someDate = (random: Random) =>
  new Date(START + Math.floor(random() * SPAN));

const textFor = (random: Random, corpus: readonly CorpusMessage[]) =>
  random() < 0.7 ? wordQuery(random, corpus) : multiWordQuery(random, corpus);

const filtered = (
  kind: QueryKind,
  random: Random,
  corpus: readonly CorpusMessage[]
): Omit<ParityQuery, "kind"> => {
  switch (kind) {
    case "from":
      return {
        ...textFor(random, corpus),
        filters: { from: pick(random, AUTHORS) },
      };
    case "in":
      return {
        ...(random() < 0.3
          ? prefixQuery(random, corpus)
          : textFor(random, corpus)),
        filters: { in: pick(random, [...CHANNELS, ...DIRECT]) },
      };
    case "has-link": {
      const base = textFor(random, corpus);
      const typed = random() < 0.5;
      return {
        text: typed ? `has:link ${base.text}` : base.text,
        reference: { ...base.reference, link: true },
        filters: typed ? {} : { has: "link" },
      };
    }
    case "date": {
      const [first, second] = [someDate(random), someDate(random)].toSorted(
        (a, b) => a.getTime() - b.getTime()
      );
      const ranges: readonly QueryFilters[] = [
        { after: first },
        { before: second },
        { after: first, before: second },
      ];
      return { ...textFor(random, corpus), filters: pick(random, ranges) };
    }
    default: {
      const roll = random();
      if (roll < 0.25) {
        return {
          text: "",
          reference: NOTHING,
          filters: { from: pick(random, AUTHORS) },
        };
      }
      if (roll < 0.5) {
        return {
          text: "",
          reference: NOTHING,
          filters: { in: pick(random, [...CHANNELS, ...DIRECT]) },
        };
      }
      if (roll < 0.75) {
        return {
          text: "has:link",
          reference: { ...NOTHING, link: true },
          filters: {},
        };
      }
      const first = someDate(random);
      return {
        text: "",
        reference: NOTHING,
        filters: {
          from: pick(random, AUTHORS),
          after: first,
          before: new Date(first.getTime() + SPAN / 10),
        },
      };
    }
  }
};

const unfiltered = (
  kind: QueryKind,
  random: Random,
  corpus: readonly CorpusMessage[]
) => {
  switch (kind) {
    case "word":
      return wordQuery(random, corpus);
    case "multi-word":
      return multiWordQuery(random, corpus);
    case "prefix":
      return prefixQuery(random, corpus);
    case "phrase":
      return phraseQuery(random, corpus);
    case "exclusion":
      return exclusionQuery(random, corpus);
    default:
      return compoundQuery(random);
  }
};

const QUERY_MIX: readonly (readonly [QueryKind, number])[] = [
  ["word", 40],
  ["multi-word", 30],
  ["prefix", 35],
  ["phrase", 30],
  ["exclusion", 25],
  ["compound", 20],
  ["from", 15],
  ["in", 15],
  ["has-link", 15],
  ["date", 15],
  ["filters-only", 12],
];

const FILTER_KINDS: ReadonlySet<QueryKind> = new Set([
  "from",
  "in",
  "has-link",
  "date",
  "filters-only",
]);

export const parityQueries = (
  random: Random,
  corpus: readonly CorpusMessage[]
): readonly ParityQuery[] =>
  QUERY_MIX.flatMap(([kind, count]) =>
    Array.from(
      { length: count },
      (): ParityQuery =>
        FILTER_KINDS.has(kind)
          ? { kind, ...filtered(kind, random, corpus) }
          : { kind, filters: {}, ...unfiltered(kind, random, corpus) }
    )
  );
