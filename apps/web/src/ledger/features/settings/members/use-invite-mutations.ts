import { useAccount } from "@/ledger/api/account-context";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  cancelInvitationMutation,
  inviteMemberMutation,
  invitesOptions,
} from "@/ledger/queries/settings-queries";

export function useInviteMutations() {
  const account = useAccount();
  const queryKey = invitesOptions(account).queryKey;
  return {
    cancel: useSettingsSave({
      mutation: cancelInvitationMutation(account),
      cache: {
        queryKey,
        apply: (invites, id) => invites.filter((invite) => invite.id !== id),
      },
      refresh: [queryKey],
      saved: "Invite revoked",
      failed: "Couldn’t revoke invite",
    }),
    invite: useSettingsSave({
      mutation: inviteMemberMutation(account),
      refresh: [queryKey],
      saved: ({ email }) => `Invite sent to ${email}`,
      failed: "Couldn’t send invite",
    }),
  };
}
