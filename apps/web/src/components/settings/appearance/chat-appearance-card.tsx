import type {
  ChatPreferences,
  ChatPreferencesPatch,
  SidebarFilter,
  SidebarSort,
} from "@avazal/schema/chat/messages/saved";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

const SIDEBAR = [
  {
    key: "dmsTab",
    title: "Show DMs as a separate tab",
    description: "Moves direct messages out of the sidebar list.",
  },
  {
    key: "dmAvatars",
    title: "Show profile photos next to DMs",
    description: "",
  },
  { key: "hideMuted", title: "Hide muted channels", description: "" },
] as const;

const SORT_LABELS: Record<SidebarSort, string> = {
  slack: "Same as Slack",
  alphabetical: "Alphabetical",
  recent: "Most recent",
};

const SHOW_LABELS: Record<SidebarFilter, string> = {
  slack: "Same as Slack",
  all: "All conversations",
  active: "Active in the last 30 days",
  unreads: "Unreads only",
};

export function ChatAppearanceCard({
  onChange,
  preferences,
}: {
  readonly onChange: (patch: ChatPreferencesPatch) => void;
  readonly preferences: ChatPreferences;
}) {
  return (
    <SettingsCard title="Slack">
      <List.Row>
        <List.Content>
          <List.Title>Message density</List.Title>
        </List.Content>
        <SettingsLane kind="control">
          <OptionSelect
            label={(value) => (value === "compact" ? "Compact" : "Comfortable")}
            name="Message density"
            onChange={(density) => onChange({ density })}
            options={["comfortable", "compact"]}
            value={preferences.density}
          />
        </SettingsLane>
      </List.Row>
      <List.Row>
        <List.Content>
          <List.Title>Conversation width</List.Title>
          <List.Description>
            Centred keeps messages in a narrower column on wide windows.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <OptionSelect
            label={(value) => (value === "centred" ? "Centred" : "Wide")}
            name="Conversation width"
            onChange={(conversationWidth) => onChange({ conversationWidth })}
            options={["wide", "centred"]}
            value={preferences.conversationWidth}
          />
        </SettingsLane>
      </List.Row>
      <List.Row>
        <List.Content>
          <List.Title>Names in messages</List.Title>
        </List.Content>
        <SettingsLane kind="control">
          <OptionSelect
            label={(value) =>
              value === "display" ? "Display names" : "Full names"
            }
            name="Names in messages"
            onChange={(names) => onChange({ names })}
            options={["display", "full"]}
            value={preferences.names}
          />
        </SettingsLane>
      </List.Row>
      <List.Row>
        <List.Content>
          <List.Title>Sort conversations</List.Title>
        </List.Content>
        <SettingsLane kind="control">
          <OptionSelect
            label={(value) => SORT_LABELS[value]}
            name="Sort conversations"
            onChange={(sidebarSort) => onChange({ sidebarSort })}
            options={["slack", "alphabetical", "recent"]}
            value={preferences.sidebarSort}
          />
        </SettingsLane>
      </List.Row>
      <List.Row>
        <List.Content>
          <List.Title>Show in sidebar</List.Title>
          <List.Description>
            Starred, open and unread conversations always show.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <OptionSelect
            label={(value) => SHOW_LABELS[value]}
            name="Show in sidebar"
            onChange={(sidebarFilter) => onChange({ sidebarFilter })}
            options={["slack", "all", "active", "unreads"]}
            value={preferences.sidebarFilter}
          />
        </SettingsLane>
      </List.Row>
      {SIDEBAR.map((row) => (
        <List.Row key={row.key}>
          <List.Content>
            <List.Title>{row.title}</List.Title>
            {row.description === "" ? null : (
              <List.Description>{row.description}</List.Description>
            )}
          </List.Content>
          <SettingsLane kind="control">
            <Switch
              aria-label={row.title}
              checked={preferences[row.key]}
              onCheckedChange={(checked) => onChange({ [row.key]: checked })}
            />
          </SettingsLane>
        </List.Row>
      ))}
    </SettingsCard>
  );
}
