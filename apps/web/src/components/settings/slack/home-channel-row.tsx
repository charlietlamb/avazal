import { List } from "@avazal/ui/components/list/list";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { channelKey, homeChannels } from "@/chat/view/chat-home";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import {
  PickerList,
  type PickerOption,
} from "@/components/pickers/picker-list";
import { SETTINGS_SELECT_TRIGGER } from "@/components/settings/forms/option-select";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { BellMark } from "@/components/tabs/tab-icons";

const ACTIVITY = "activity";

const ACTIVITY_OPTION: PickerOption<string> = {
  id: ACTIVITY,
  label: "Notifications",
  leading: <BellMark className="size-3.5 text-ink-subtle" />,
};

export function HomeChannelRow() {
  const { preferences, set } = useChatPreferences();
  const value = preferences.homeChannel;
  const onChange = (homeChannel: string | null) => set({ homeChannel });
  const [open, setOpen] = useState(false);
  const workspaces = useQuery(workspacesQuery);
  const workspaceId =
    selectConnection(workspaces.data ?? [], undefined)?.workspace.id ?? null;
  const sidebar = useQuery(sidebarQuery(workspaceId));
  const channels = homeChannels(sidebar.data?.rows ?? []).toSorted((a, b) =>
    a.name.localeCompare(b.name)
  );
  const saved =
    value === null
      ? undefined
      : channels.find(
          (channel) => channelKey(channel.name) === channelKey(value)
        );
  const options = [
    ACTIVITY_OPTION,
    ...channels.map(
      (channel): PickerOption<string> => ({
        id: channel.id,
        label: channel.name,
        leading: (
          <ConversationIcon
            className="size-3 text-ink-subtle"
            conversation={channel}
          />
        ),
      })
    ),
  ];
  const pick = (id: string) => {
    onChange(
      id === ACTIVITY
        ? null
        : (channels.find((channel) => channel.id === id)?.name ?? null)
    );
    setOpen(false);
  };
  return (
    <List.Row>
      <List.Content>
        <List.Title>Open Slack to</List.Title>
        <List.Description>
          Where Go to Slack lands. Falls back to Notifications if the channel is
          missing.
        </List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <Popover onOpenChange={setOpen} open={open}>
          <PopoverTrigger
            aria-label="Open Slack to"
            className={cn(
              buttonVariants({ size: "sm", variant: "outline" }),
              SETTINGS_SELECT_TRIGGER
            )}
          >
            <span className="min-w-0 flex-1 truncate text-left">
              {value === null ? "Notifications" : `#${saved?.name ?? value}`}
            </span>
            <CaretDownIcon className="pointer-events-none" />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="flex w-56 flex-col overflow-hidden p-1"
          >
            <PickerList
              onPick={pick}
              options={options}
              placeholder="Find a channel"
              value={value === null ? ACTIVITY : (saved?.id ?? null)}
            />
          </PopoverContent>
        </Popover>
      </SettingsLane>
    </List.Row>
  );
}
