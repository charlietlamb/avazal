import {
  matchesQuery,
  parseSearchQuery,
  type SearchQuery,
} from "../search/query";
import { indexedPrefix, normalise } from "../search/text";

const MIN_TITLE_WORDS = 2;

export const typeAheadQuery = (text: string): SearchQuery =>
  parseSearchQuery(`${text.trim()}*`);

export const matchesTitle = (query: SearchQuery, title: string) =>
  matchesQuery(normalise(title), query);

export const titleShare = (title: string, text: string) => {
  const wanted = [...new Set(normalise(title))];
  if (wanted.length < MIN_TITLE_WORDS) {
    return 0;
  }
  const words = normalise(text);
  const found = wanted.filter((word) =>
    matchesQuery(words, typeAheadQuery(indexedPrefix(word) ?? word))
  );
  return found.length / wanted.length;
};
