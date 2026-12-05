import { plural } from "@avazal/ui/lib/text/plural";
import { useSuspenseQuery } from "@tanstack/react-query";
import { isRecording, type SlackChannel } from "@/ledger/api/contract/slack";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopePicker } from "@/ledger/features/sources/scope-picker";
import { useSlackChannelSave } from "@/ledger/features/sources/use-slack-channel-save";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { slackChannelsOptions } from "@/ledger/queries/slack-queries";

const itemOf = (channel: SlackChannel): ScopeItem => ({
  id: channel.id,
  name: channel.name,
  glyph: "#",
  selected: isRecording(channel),
  ...(channel.memberCount === undefined
    ? {}
    : { meta: plural(channel.memberCount, "member") }),
});

export function SlackScope({ sourceId }: { readonly sourceId: string }) {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const { data } = useSuspenseQuery(slackChannelsOptions(sourceId));
  const save = useSlackChannelSave(sourceId);
  return (
    <ScopePicker
      disabled={session.role === "member"}
      items={data.items.map(itemOf)}
      label="Channels"
      noun="channels"
      onToggle={(item, selected) =>
        save.mutate({ channel: item.id, name: item.name, selected })
      }
    />
  );
}
