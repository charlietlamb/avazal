import {
  matchesQuery,
  parseSearchQuery,
  type SearchQuery,
} from "../search-query";
import { normalise } from "../search-text";

export const typeAheadQuery = (text: string): SearchQuery =>
  parseSearchQuery(`${text.trim()}*`);

export const matchesTitle = (query: SearchQuery, title: string) =>
  matchesQuery(normalise(title), query);
