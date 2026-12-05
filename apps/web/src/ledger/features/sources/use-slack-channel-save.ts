import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  setSlackChannelMutation,
  slackChannelsOptions,
} from "@/ledger/queries/slack-queries";
import { sourceKeys } from "@/ledger/queries/source-queries";

export function useSlackChannelSave(sourceId: string) {
  const queryKey = slackChannelsOptions(sourceId).queryKey;
  return useSettingsSave({
    mutation: setSlackChannelMutation(sourceId),
    cache: {
      queryKey,
      apply: (current, choice) => ({
        items: current.items.map((channel) =>
          channel.id === choice.channel
            ? { ...channel, state: choice.selected ? "recording" : "stopped" }
            : channel
        ),
      }),
    },
    refresh: [queryKey, sourceKeys.detail(sourceId), sourceKeys.list()],
    saved: ({ name, selected }) =>
      selected ? `Recording #${name}` : `Stopped recording #${name}`,
    failed: ({ name }) => `Couldn’t update #${name}`,
  });
}
