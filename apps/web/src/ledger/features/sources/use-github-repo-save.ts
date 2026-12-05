import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  githubReposOptions,
  githubStatusOptions,
  setGitHubRepoMutation,
} from "@/ledger/queries/github-queries";

export function useGitHubRepoSave(installationId: string) {
  const queryKey = githubReposOptions(installationId).queryKey;
  return useSettingsSave({
    mutation: setGitHubRepoMutation(installationId),
    cache: {
      queryKey,
      apply: (current, choice) => ({
        ...current,
        items: current.items.map((repo) =>
          repo.id === choice.repo
            ? { ...repo, selected: choice.selected }
            : repo
        ),
      }),
    },
    refresh: [githubStatusOptions().queryKey],
    saved: ({ name, selected }) =>
      selected ? `Recording ${name}` : `Stopped recording ${name}`,
    failed: ({ name }) => `Couldn’t update ${name}`,
  });
}
