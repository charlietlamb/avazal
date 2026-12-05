import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  githubReposOptions,
  setGitHubScopeMutation,
} from "@/ledger/queries/github-queries";

export function useGitHubScopeSave(installationId: string) {
  return useSettingsSave({
    mutation: setGitHubScopeMutation(installationId),
    cache: {
      queryKey: githubReposOptions(installationId).queryKey,
      apply: (current, scope) => ({ ...current, scope }),
    },
    refresh: [],
    saved: "GitHub activity saved",
    failed: "Couldn’t save GitHub activity",
  });
}
