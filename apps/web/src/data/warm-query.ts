import type {
  FetchQueryOptions,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";

export const warmQuery = <T, K extends QueryKey>(
  queryClient: QueryClient,
  options: FetchQueryOptions<T, Error, T, K>,
  onlyMissing: boolean
) =>
  onlyMissing
    ? queryClient.ensureQueryData(options).catch(() => undefined)
    : queryClient.prefetchQuery(options);
