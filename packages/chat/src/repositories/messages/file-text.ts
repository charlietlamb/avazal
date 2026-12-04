import {
  isBlankQuery,
  parseSearchQuery,
  type SearchQuery,
} from "@avazal/contracts/search/query";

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
