import { matchesWords, rankBy } from "@avazal/schema/match";
import {
  isSearchSummary,
  type ObjectSummary,
  type SearchSummary,
} from "@avazal/schema/refs/object-summary";
import {
  type QueryCache,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo, useSyncExternalStore } from "react";
import { refSearchQuery } from "@/objects/ref-queries";
import { makeObjectIndex, type ObjectIndex } from "@/search/object-index";

const indexes = new WeakMap<QueryCache, ObjectIndex>();

const indexFor = (cache: QueryCache) => {
  const existing = indexes.get(cache);
  if (existing !== undefined) {
    return existing;
  }
  const index = makeObjectIndex(cache);
  indexes.set(cache, index);
  return index;
};

const NO_OBJECTS: readonly SearchSummary[] = [];

export const mergeFound = (
  local: readonly SearchSummary[],
  remote: readonly ObjectSummary[],
  text: string,
  limit: number
): readonly SearchSummary[] => {
  const shown = new Set(local.map(({ id }) => id));
  const extra = remote
    .filter(isSearchSummary)
    .filter(({ id, title }) => !shown.has(id) && matchesWords(text, title));
  return [...local, ...extra].slice(0, limit);
};

export function useObjectSearch(
  text: string | null,
  limit: number,
  enabled = true
): readonly SearchSummary[] {
  const index = indexFor(useQueryClient().getQueryCache());
  const objects = useSyncExternalStore(
    index.subscribe,
    index.objects,
    () => NO_OBJECTS
  );
  const wanted = enabled ? (text?.trim() ?? "") : "";
  const local = useMemo(
    () =>
      wanted === ""
        ? NO_OBJECTS
        : rankBy(objects, ({ title }) => title, wanted).slice(0, limit),
    [objects, wanted, limit]
  );
  const remote = useQuery(
    refSearchQuery(local.length < limit ? wanted : null)
  ).data;
  return useMemo(
    () => mergeFound(local, remote ?? NO_OBJECTS, wanted, limit),
    [local, remote, wanted, limit]
  );
}
