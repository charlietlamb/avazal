const WHITESPACE = /\s+/;
const WORD_START = /[^\p{L}\p{N}]/u;

export interface MatchSpan {
  readonly end: number;
  readonly start: number;
}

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

export const labelRank = (label: string, search: string) => {
  const span = matchSpan(label, search);
  if (span === null) {
    return 0;
  }
  if (span.start === 0) {
    return 3;
  }
  return startsWord(label, span.start) ? 2 : 1;
};

export const rankBy = <T>(
  items: Iterable<T>,
  labelOf: (item: T) => string,
  search: string
): readonly T[] =>
  search.trim() === ""
    ? [...items]
    : [...items]
        .map((item) => ({ item, label: labelOf(item) }))
        .map((entry) => ({ ...entry, rank: labelRank(entry.label, search) }))
        .filter(({ rank }) => rank > 0)
        .toSorted(
          (left, right) =>
            right.rank - left.rank || left.label.length - right.label.length
        )
        .map(({ item }) => item);
