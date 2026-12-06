import type { DataTag, QueryClient, QueryKey } from "@tanstack/react-query";

export interface OptimisticCache<TVariables, TCache> {
  readonly apply: (current: TCache, variables: TVariables) => TCache;
  readonly onRollback?: (previous: TCache) => void;
  readonly queryKey: DataTag<QueryKey, TCache, Error>;
}

export interface OptimisticSnapshot<TCache> {
  readonly previous: TCache | undefined;
}

export const optimistic = <TVariables, TCache>(
  queryClient: QueryClient,
  cache: OptimisticCache<TVariables, TCache> | undefined
) => ({
  onMutate: async (
    variables: TVariables
  ): Promise<OptimisticSnapshot<TCache>> => {
    if (cache === undefined) {
      return { previous: undefined };
    }
    await queryClient.cancelQueries({ queryKey: cache.queryKey });
    const previous = queryClient.getQueryData(cache.queryKey);
    if (previous !== undefined) {
      queryClient.setQueryData(
        cache.queryKey,
        cache.apply(previous, variables)
      );
    }
    return { previous };
  },
  rollback: (snapshot: OptimisticSnapshot<TCache> | undefined) => {
    const previous = snapshot?.previous;
    if (cache !== undefined && previous !== undefined) {
      queryClient.setQueryData(cache.queryKey, previous);
      cache.onRollback?.(previous);
    }
  },
});
