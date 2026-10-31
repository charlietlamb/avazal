import type { ImportMode } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { List } from "@avazal/ui/components/list";
import { SearchField } from "@avazal/ui/components/search-field";
import { Switch } from "@avazal/ui/components/switch";
import { useState } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";
import { JoinButton } from "@/components/chat/directory/join-button";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import type { ChannelRow } from "@/settings/slack-import-rows";

const FILTERS = ["all", "on", "off", "external"] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_LABELS: Record<Filter, string> = {
  all: "All",
  on: "On",
  off: "Off",
  external: "External",
};

const count = (messages: number) =>
  `${messages.toLocaleString()} ${messages === 1 ? "message" : "messages"}`;

const describe = (row: ChannelRow, on: boolean) => {
  const history = on
    ? {
        waiting: "Waiting to import",
        importing: `Importing… ${count(row.messages)}`,
        complete: `${count(row.messages)} imported`,
      }[row.history]
    : "History not imported";
  return [
    row.external ? "External" : null,
    row.joined ? null : "Not joined",
    history,
  ]
    .filter((part) => part !== null)
    .join(" · ");
};

const matches = (row: ChannelRow, on: boolean, filter: Filter, query: string) =>
  row.title.toLowerCase().includes(query.trim().toLowerCase()) &&
  {
    all: true,
    on,
    off: !on,
    external: row.external,
  }[filter];

export function ChannelImportList({
  joining,
  mode,
  onJoin,
  onToggle,
  rows,
}: {
  readonly joining: ConversationId | null;
  readonly mode: ImportMode;
  readonly onJoin: (row: ChannelRow) => void;
  readonly onToggle: (row: ChannelRow, enabled: boolean) => void;
  readonly rows: readonly ChannelRow[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const followsMode = (row: ChannelRow) => mode === "all" && row.joined;
  const isOn = (row: ChannelRow) => followsMode(row) || row.enabled;
  const shown = rows.filter((row) => matches(row, isOn(row), filter, query));
  const on = rows.filter(isOn).length;
  return (
    <SettingsCard title="Channels" trailing={`${on} of ${rows.length} on`}>
      <List.Row>
        <SearchField className="h-7.5 min-w-0 flex-1">
          <SearchField.Icon render={<SearchIcon />} />
          <SearchField.Input
            onValue={setQuery}
            placeholder="Filter channels"
            value={query}
          />
        </SearchField>
        <SettingsLane kind="control">
          <OptionSelect
            label={(value) => FILTER_LABELS[value]}
            name="Show"
            onChange={setFilter}
            options={FILTERS}
            value={filter}
          />
        </SettingsLane>
      </List.Row>
      {shown.map((row) => (
        <List.Row key={row.conversationId}>
          <List.Content>
            <List.Title>{row.title}</List.Title>
            <List.Description>{describe(row, isOn(row))}</List.Description>
          </List.Content>
          <SettingsLane className="gap-3" kind="control">
            {row.joined ? null : (
              <JoinButton
                joining={joining === row.conversationId}
                onJoin={() => onJoin(row)}
              />
            )}
            <Switch
              aria-label={`Import ${row.title}`}
              checked={isOn(row)}
              disabled={followsMode(row)}
              onCheckedChange={(enabled) => onToggle(row, enabled)}
            />
          </SettingsLane>
        </List.Row>
      ))}
      {shown.length === 0 ? (
        <List.Row>
          <List.Content>
            <List.Description>No channels match.</List.Description>
          </List.Content>
        </List.Row>
      ) : null}
    </SettingsCard>
  );
}
