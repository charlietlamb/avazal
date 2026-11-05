import type { QueryClient, QueryKey } from "@tanstack/react-query";

export const seedQuery = <Data>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  data: Data | undefined,
  defaults: { readonly staleTime?: number } = {}
) => {
  queryClient.setQueryDefaults(queryKey, { ...defaults, enabled: false });
  if (data !== undefined) {
    queryClient.setQueryData(queryKey, data);
  }
};
