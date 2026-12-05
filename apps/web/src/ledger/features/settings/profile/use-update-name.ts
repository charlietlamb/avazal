import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import {
  authSessionOptions,
  updateUserMutation,
} from "@/ledger/queries/auth-queries";
import {
  membersOptions,
  sessionOptions,
} from "@/ledger/queries/settings-queries";

export function useUpdateName() {
  const account = useAccount();
  const queryClient = useQueryClient();
  const update = useMutation({
    ...updateUserMutation(account),
    onSuccess: () =>
      Promise.all(
        [
          authSessionOptions(account).queryKey,
          sessionOptions().queryKey,
          membersOptions().queryKey,
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
      ),
  });
  return (name: string) => update.mutateAsync(name);
}
