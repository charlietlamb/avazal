const WHITESPACE = /\s+/;
const WORD_START = /[^\p{L}\p{N}]/u;
const WORD = /\p{Lu}?[\p{Ll}\p{N}]+|\p{Lu}+(?![\p{Ll}])|\p{L}+/gu;
const MARKS = /\p{M}/gu;

interface MatchSpan {
  readonly end: number;
  readonly start: number;
}

export const MatchTier = {
  none: 0,
  infix: 1,
  initials: 2,
  word: 3,
  prefix: 4,
  exact: 5,
} as const;
export type MatchTier = (typeof MatchTier)[keyof typeof MatchTier];

const MEMO_LIMIT = 50_000;

const memoized = <T>(compute: (text: string) => T) => {
  const memo = new Map<string, T>();
  return (text: string): T => {
    const known = memo.get(text);
    if (known !== undefined) {
      return known;
    }
    if (memo.size >= MEMO_LIMIT) {
      memo.clear();
    }
    const value = compute(text);
    memo.set(text, value);
    return value;
  };
};

interface LabelShape {
  readonly folded: string;
  readonly parts: readonly string[];
  readonly whole: string;
}

const shapeOf = memoized((text): LabelShape => {
  const unmarked = text.normalize("NFKD").replace(MARKS, "");
  const parts = (unmarked.match(WORD) ?? []).map((word) => word.toLowerCase());
  return { folded: unmarked.toLowerCase(), parts, whole: parts.join(" ") };
});

const words = (search: string) =>
  search.toLowerCase().trim().split(WHITESPACE).filter(Boolean);

export const matchesWords = (
  search: string,
  ...fields: readonly (string | null | undefined)[]
) => {
  const haystack = fields.filter(Boolean).join(" ").toLowerCase();
  return words(search).every((word) => haystack.includes(word));
};

const startsWord = (label: string, index: number) =>
  index === 0 || WORD_START.test(label.charAt(index - 1));

export const matchSpan = (label: string, search: string): MatchSpan | null => {
  const needle = search.trim().toLowerCase();
  if (needle === "") {
    return null;
  }
  const haystack = label.toLowerCase();
  let index = haystack.indexOf(needle);
  let first: number | null = null;
  while (index !== -1) {
    if (startsWord(label, index)) {
      return { start: index, end: index + needle.length };
    }
    first ??= index;
    index = haystack.indexOf(needle, index + 1);
  }
  return first === null ? null : { start: first, end: first + needle.length };
};

const everyTermStartsAWord = (
  terms: readonly string[],
  parts: readonly string[]
) => {
  if (terms.length === 1) {
    return parts.some((part) => part.startsWith(terms[0] ?? ""));
  }
  const free = [...parts];
  return terms.every((term) => {
    const at = free.findIndex((part) => part.startsWith(term));
    return at !== -1 && free.splice(at, 1).length === 1;
  });
};

const spansWordStarts = (needle: string, parts: readonly string[]) => {
  let failed: Set<number> | undefined;
  const walk = (offset: number, at: number, used: number): boolean => {
    if (offset === needle.length) {
      return used > 1;
    }
    const part = parts[at] ?? "";
    if (part.charAt(0) !== needle.charAt(offset)) {
      return false;
    }
    const state = (offset * (parts.length + 1) + at) * 3 + Math.min(used, 2);
    failed ??= new Set();
    if (failed.has(state)) {
      return false;
    }
    failed.add(state);
    for (
      let length = 1;
      length <= part.length &&
      offset + length <= needle.length &&
      part[length - 1] === needle[offset + length - 1];
      length += 1
    ) {
      if (walk(offset + length, at + 1, used + 1)) {
        return true;
      }
    }
    return false;
  };
  return parts.some((_, start) => walk(0, start, 0));
};

export type LabelRanker = (label: string) => MatchTier;

export const labelRanker = (search: string): LabelRanker => {
  const query = shapeOf(search.trim());
  const terms = query.parts;
  if (terms.length === 0) {
    return () => MatchTier.none;
  }
  const initials = terms.join("");
  return (label) => {
    const { folded, parts, whole } = shapeOf(label);
    if (whole === query.whole) {
      return MatchTier.exact;
    }
    if (whole.startsWith(query.whole)) {
      return MatchTier.prefix;
    }
    if (everyTermStartsAWord(terms, parts)) {
      return MatchTier.word;
    }
    if (spansWordStarts(initials, parts)) {
      return MatchTier.initials;
    }
    return folded.includes(query.folded) ? MatchTier.infix : MatchTier.none;
  };
};

export const labelRank = (label: string, search: string): MatchTier =>
  labelRanker(search)(label);

export const bestRank = (
  labels: readonly (string | null | undefined)[],
  rank: LabelRanker
): MatchTier =>
  labels.reduce<MatchTier>(
    (best, label) =>
      label ? (Math.max(best, rank(label)) as MatchTier) : best,
    MatchTier.none
  );

export const withoutInfix = <T extends { readonly rank: MatchTier }>(
  matches: readonly T[]
): readonly T[] => {
  const strong = matches.filter(({ rank }) => rank > MatchTier.infix);
  return strong.length > 0
    ? strong
    : matches.filter(({ rank }) => rank === MatchTier.infix);
};

export const rankBy = <T>(
  items: Iterable<T>,
  labelOf: (item: T) => string,
  search: string
): readonly T[] => {
  if (search.trim() === "") {
    return [...items];
  }
  const rank = labelRanker(search);
  return withoutInfix(
    [...items].map((item) => {
      const label = labelOf(item);
      return { item, label, rank: rank(label) };
    })
  )
    .toSorted(
      (left, right) =>
        right.rank - left.rank || left.label.length - right.label.length
    )
    .map(({ item }) => item);
};
