import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isRecording, type SlackChannel } from "@/ledger/api/contract/slack";
import { Switch } from "@/ledger/components/controls/switch";
import {
  setSlackChannelMutation,
  slackChannelsOptions,
} from "@/ledger/queries/slack-queries";

export function SlackChannelRow({
  channel,
  sourceId,
  manager,
}: {
  readonly channel: SlackChannel;
  readonly sourceId: string;
  readonly manager: boolean;
}) {
  const queryClient = useQueryClient();
  const set = useMutation({
    ...setSlackChannelMutation(sourceId),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: slackChannelsOptions(sourceId).queryKey,
      }),
  });
  const id = `slack-channel-${channel.id}`;
  const recording = set.isPending
    ? set.variables.selected
    : isRecording(channel);
  return (
    <div className="flex h-8.5 shrink-0 items-center gap-2">
      <label
        className="min-w-0 truncate text-ink-body text-label/4.5"
        htmlFor={id}
      >
        #{channel.name}
      </label>
      {channel.memberCount === undefined ? null : (
        <div className="font-mono text-ink-faint text-xs/4">
          {channel.memberCount}
        </div>
      )}
      <Switch
        checked={recording}
        className="ml-auto"
        disabled={!manager || set.isPending}
        id={id}
        onCheckedChange={(selected) =>
          set.mutate({ channel: channel.id, selected })
        }
      />
    </div>
  );
}
