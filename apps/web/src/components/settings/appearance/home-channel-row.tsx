import { List } from "@avazal/ui/components/list/list";
import { useQuery } from "@tanstack/react-query";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { channelKey, homeChannels } from "@/chat/view/chat-home";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

const ACTIVITY = "";

export function HomeChannelRow({
  onChange,
  value,
}: {
  readonly onChange: (homeChannel: string | null) => void;
  readonly value: string | null;
}) {
  const workspaces = useQuery(workspacesQuery);
  const workspaceId =
    selectConnection(workspaces.data ?? [], undefined)?.workspace.id ?? null;
  const sidebar = useQuery(sidebarQuery(workspaceId));
  const names = homeChannels(sidebar.data?.rows ?? [])
    .map((channel) => channel.name)
    .toSorted((a, b) => a.localeCompare(b));
  const saved =
    value === null
      ? ACTIVITY
      : (names.find((name) => channelKey(name) === channelKey(value)) ?? value);
  const options = [ACTIVITY, ...new Set([saved, ...names].filter(Boolean))];
  return (
    <List.Row>
      <List.Content>
        <List.Title>Open Slack to</List.Title>
        <List.Description>
          Where Go to Slack lands. Falls back to Activity if the channel is
          missing.
        </List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <OptionSelect
          label={(name) => (name === ACTIVITY ? "Activity" : `#${name}`)}
          name="Open Slack to"
          onChange={(name) => onChange(name === ACTIVITY ? null : name)}
          options={options}
          value={saved}
        />
      </SettingsLane>
    </List.Row>
  );
}
