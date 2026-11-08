import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { postBrandRefresh } from "@/settings/api/settings-api";
import { fullOrganizationQuery } from "@/settings/api/settings-queries";
import { brandRefreshError } from "@/settings/brand/brand-refresh";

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
