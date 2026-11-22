import type { QueryClient, QueryKey } from "@tanstack/react-query";

/* setQueryData alone creates the query with the client's default gcTime, which
   is too short to be kept on the device; building it first keeps the options'. */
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
