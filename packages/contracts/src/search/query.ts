import { normalise } from "./text";

export interface SearchFilters {
  readonly after: string | null;
  readonly before: string | null;
  readonly from: readonly string[];
  readonly has: readonly string[];
  readonly in: readonly string[];
  readonly is: readonly string[];
}

interface Phrase {
  readonly prefixLast: boolean;
  readonly words: readonly string[];
}

export interface SearchQuery {
  readonly excluded: readonly string[];
  readonly filters: SearchFilters;
  readonly phrases: readonly Phrase[];
  readonly prefixes: readonly string[];
  readonly words: readonly string[];
}

const TOKEN = /(-?)"([^"]*)"?|(\S+)/g;
const FILTER = /^(from|in|has|is|before|after):(.+)$/i;
const PREFIX_MARK = /\*+$/;

interface Draft {
  after: string | null;
  before: string | null;
  excluded: string[];
  from: string[];
  has: string[];
  in: string[];
  is: string[];
  phrases: Phrase[];
  prefixes: string[];
  words: string[];
}

const addFilter = (draft: Draft, name: string, value: string) => {
  switch (name) {
    case "from":
      draft.from.push(value);
      return;
    case "in":
      draft.in.push(value);
      return;
    case "has":
      draft.has.push(value.toLowerCase());
      return;
    case "is":
      draft.is.push(value.toLowerCase());
      return;
    case "before":
      draft.before = value;
      return;
    default:
      draft.after = value;
  }
};

const addTerms = (draft: Draft, raw: string) => {
  const excluded = raw.startsWith("-") && raw.length > 1;
  const body = excluded ? raw.slice(1) : raw;
  const prefix = PREFIX_MARK.test(body);
  const words = normalise(body.replace(PREFIX_MARK, ""));
  if (words.length === 0) {
    return;
  }
  if (excluded) {
    draft.excluded.push(...words);
    return;
  }
  const last = words.at(-1) ?? "";
  const whole = prefix ? words.slice(0, -1) : words;
  if (words.length > 1) {
    draft.phrases.push({ words, prefixLast: prefix });
  }
  if (prefix) {
    draft.prefixes.push(last);
    draft.words.push(...whole);
    return;
  }
  draft.words.push(...whole);
};

const MAX_TERMS = 32;
const MAX_PHRASES = 8;

const unique = (values: readonly string[]) =>
  [...new Set(values)].slice(0, MAX_TERMS);

export const parseSearchQuery = (raw: string): SearchQuery => {
  const draft: Draft = {
    after: null,
    before: null,
    excluded: [],
    from: [],
    has: [],
    in: [],
    is: [],
    phrases: [],
    prefixes: [],
    words: [],
  };
  for (const match of raw.matchAll(TOKEN)) {
    const [, negation, quoted, bare] = match;
    if (quoted !== undefined) {
      const words = normalise(quoted);
      if (negation === "-") {
        draft.excluded.push(...words);
      } else if (words.length > 1) {
        draft.phrases.push({ words, prefixLast: false });
        draft.words.push(...words);
      } else {
        draft.words.push(...words);
      }
      continue;
    }
    const filter = FILTER.exec(bare ?? "");
    if (filter?.[1] !== undefined && filter[2] !== undefined) {
      addFilter(draft, filter[1].toLowerCase(), filter[2]);
      continue;
    }
    addTerms(draft, bare ?? "");
  }
  return {
    words: unique(draft.words),
    prefixes: unique(draft.prefixes),
    phrases: draft.phrases.slice(0, MAX_PHRASES),
    excluded: unique(draft.excluded),
    filters: {
      from: draft.from,
      in: draft.in,
      has: unique(draft.has),
      is: unique(draft.is),
      before: draft.before,
      after: draft.after,
    },
  };
};

export const isBlankQuery = (query: SearchQuery) =>
  query.words.length === 0 &&
  query.prefixes.length === 0 &&
  query.phrases.length === 0 &&
  query.excluded.length === 0;

const containsRun = (tokens: readonly string[], phrase: Phrase) => {
  const { words } = phrase;
  for (let start = 0; start + words.length <= tokens.length; start += 1) {
    const hit = words.every((word, offset) => {
      const token = tokens[start + offset] ?? "";
      return phrase.prefixLast && offset === words.length - 1
        ? token.startsWith(word)
        : token === word;
    });
    if (hit) {
      return true;
    }
  }
  return false;
};

export const matchesQuery = (
  tokens: readonly string[],
  query: SearchQuery
): boolean => {
  const present = new Set(tokens);
  return (
    query.words.every((word) => present.has(word)) &&
    query.prefixes.every((prefix) =>
      tokens.some((token) => token.startsWith(prefix))
    ) &&
    query.phrases.every((phrase) => containsRun(tokens, phrase)) &&
    query.excluded.every((word) => !present.has(word))
  );
};
