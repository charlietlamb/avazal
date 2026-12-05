import { useAccount } from "@/ledger/api/account-context";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  authSessionOptions,
  updateUserMutation,
} from "@/ledger/queries/auth-queries";
import {
  membersOptions,
  sessionOptions,
} from "@/ledger/queries/settings-queries";

export function useUpdateName(rollback: (name: string) => void) {
  const account = useAccount();
  const queryKey = authSessionOptions(account).queryKey;
  return useSettingsSave({
    mutation: updateUserMutation(account),
    cache: {
      queryKey,
      apply: (current, name) => ({
        ...current,
        user: { ...current.user, name },
      }),
      onRollback: (previous) => rollback(previous.user.name),
    },
    refresh: [queryKey, sessionOptions().queryKey, membersOptions().queryKey],
    saved: "Name saved",
    failed: "Couldn’t save name",
  });
}
