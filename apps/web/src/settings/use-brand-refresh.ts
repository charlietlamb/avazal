import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { brandRefreshError } from "@/settings/brand-refresh";
import { postBrandRefresh } from "@/settings/settings-api";
import { fullOrganizationQuery } from "@/settings/settings-queries";

export function useBrandRefresh(domain: string | null) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: postBrandRefresh,
    meta: INLINE_ERRORS,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: fullOrganizationQuery.queryKey,
      }),
  });
  return {
    refreshing: mutation.isPending,
    error: mutation.isError ? brandRefreshError(mutation.error, domain) : null,
    refresh: () => mutation.mutate(),
  };
}
