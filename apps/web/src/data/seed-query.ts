import type { QueryClient, QueryKey } from "@tanstack/react-query";

export const seedQuery = <T>(
  queryClient: QueryClient,
  {
    gcTime,
    queryKey,
  }: { readonly gcTime?: number; readonly queryKey: QueryKey },
  data: T
) => {
  queryClient.getQueryCache().build(queryClient, { queryKey, gcTime });
  queryClient.setQueryData<T>(queryKey, data);
};
