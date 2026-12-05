import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  linearStatusOptions,
  linearTeamsOptions,
  setLinearTeamMutation,
} from "@/ledger/queries/linear-queries";

export function useLinearTeamSave(organizationId: string) {
  return useSettingsSave({
    mutation: setLinearTeamMutation(organizationId),
    cache: {
      queryKey: linearTeamsOptions(organizationId).queryKey,
      apply: (current, choice) => ({
        items: current.items.map((team) =>
          team.id === choice.team
            ? { ...team, selected: choice.selected }
            : team
        ),
      }),
    },
    refresh: [linearStatusOptions().queryKey],
    saved: ({ name, selected }) =>
      selected ? `Recording ${name}` : `Stopped recording ${name}`,
    failed: ({ name }) => `Couldn’t update ${name}`,
  });
}
