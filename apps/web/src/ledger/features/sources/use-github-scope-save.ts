import { isGithubApp, type Source } from "@/ledger/api/contract/source";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  githubScopeMutation,
  sourceOptions,
} from "@/ledger/queries/source-queries";

export function useGitHubScopeSave(sourceId: string) {
  return useSettingsSave({
    mutation: githubScopeMutation(sourceId),
    cache: {
      queryKey: sourceOptions(sourceId).queryKey,
      apply: (current: Source, scope) =>
        isGithubApp(current)
          ? { ...current, github: { ...current.github, scope } }
          : current,
    },
    refresh: [],
    saved: "GitHub activity saved",
    failed: "Couldn’t save GitHub activity",
  });
}
