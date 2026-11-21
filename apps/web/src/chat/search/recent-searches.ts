import { Schema } from "effect";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";

const MAX_RECENT_SEARCHES = 6;

const EMPTY: readonly string[] = [];
const recent = storedStore(
  "avazal:recent-searches:v1",
  Schema.Array(Schema.String),
  EMPTY
);

const sameSearch = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

export const withRecentSearch = (
  searches: readonly string[],
  search: string
): readonly string[] => {
  const query = search.trim();
  if (query === "" || (searches[0] !== undefined && searches[0] === query)) {
    return searches;
  }
  return [
    query,
    ...searches.filter((entry) => !sameSearch(entry, query)),
  ].slice(0, MAX_RECENT_SEARCHES);
};

export const recordRecentSearch = (search: string) =>
  recent.set(withRecentSearch(recent.get(), search));

export const forgetRecentSearch = (search: string) =>
  recent.set(recent.get().filter((entry) => entry !== search));

export const useRecentSearches = () => useStore(recent);
