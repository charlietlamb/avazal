import { useAccount } from "@/ledger/api/account-context";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  joinByDomainMutation,
  renameWorkspaceMutation,
  sessionOptions,
  workspaceOptions,
} from "@/ledger/queries/settings-queries";

interface WorkspaceRollback {
  readonly joinByDomain: (enabled: boolean) => void;
  readonly name: (name: string) => void;
}

export function useWorkspaceSaves(rollback: WorkspaceRollback) {
  const account = useAccount();
  const queryKey = workspaceOptions(account).queryKey;
  const refresh = [queryKey, sessionOptions().queryKey];
  return {
    rename: useSettingsSave({
      mutation: renameWorkspaceMutation(account),
      cache: {
        queryKey,
        apply: (workspace, name) => ({ ...workspace, name }),
        onRollback: (previous) => rollback.name(previous.name),
      },
      refresh,
      saved: "Workspace name saved",
      failed: "Couldn’t save workspace name",
    }),
    joinByDomain: useSettingsSave({
      mutation: joinByDomainMutation(account),
      cache: {
        queryKey,
        apply: (workspace, enabled) => ({
          ...workspace,
          join: { ...workspace.join, enabled },
        }),
        onRollback: (previous) => rollback.joinByDomain(previous.join.enabled),
      },
      refresh,
      saved: (enabled) =>
        enabled ? "Domain joining turned on" : "Domain joining turned off",
      failed: "Couldn’t change domain joining",
    }),
  };
}
