import {
  isBlankQuery,
  parseSearchQuery,
  type SearchQuery,
} from "@avazal/crypto/search/query";

export const fileTextQuery = (text: string): SearchQuery | null => {
  const parsed = parseSearchQuery(text);
  if (isBlankQuery(parsed)) {
    return null;
  }
  return {
    ...parsed,
    words: [],
    prefixes: [...new Set([...parsed.prefixes, ...parsed.words])],
  };
};
