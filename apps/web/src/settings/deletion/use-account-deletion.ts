import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  accountDeletionQuery,
  cancelAccountDeletion,
  requestAccountDeletion,
} from "@/settings/api/deletion-api";

export function useAccountDeletion(enabled: boolean) {
  const client = useQueryClient();
  const status = useQuery({ ...accountDeletionQuery, enabled });
  const refresh = async (
    data: Awaited<ReturnType<typeof cancelAccountDeletion>>
  ) => {
    client.setQueryData(accountDeletionQuery.queryKey, data);
    await client.invalidateQueries({ queryKey: accountDeletionQuery.queryKey });
  };
  const cancel = useMutation({
    mutationFn: cancelAccountDeletion,
    meta: INLINE_ERRORS,
    onSuccess: refresh,
  });
  const schedule = async (confirmation: string) => {
    await refresh(await requestAccountDeletion(confirmation));
  };
  return { status, cancel, schedule };
}
