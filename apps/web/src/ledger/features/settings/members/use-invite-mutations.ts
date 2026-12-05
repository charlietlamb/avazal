import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import {
  cancelInvitationMutation,
  inviteMemberMutation,
  invitesOptions,
} from "@/ledger/queries/settings-queries";

export function useInviteMutations() {
  const account = useAccount();
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({
      queryKey: invitesOptions(account).queryKey,
    });
  return {
    cancel: useMutation({ ...cancelInvitationMutation(account), onSuccess }),
    invite: useMutation({ ...inviteMemberMutation(account), onSuccess }),
  };
}
