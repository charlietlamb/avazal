import type { ImportMode } from "@avazal/schema/chat/chat";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useState } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";
import { JoinButton } from "@/components/chat/directory/channels/join-button";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  CHANNEL_FILTER_LABELS,
  CHANNEL_FILTERS,
  type ChannelFilter,
  channelDescription,
  channelMatches,
  emptyChannelsMessage,
} from "@/settings/slack-import/channel-import-view";
import type { ChannelRow } from "@/settings/slack-import/slack-import-rows";

const LOADING_ROWS = 4;

function LoadingRows() {
  return (
    <>
      <span className="sr-only" role="status">
        Loading channels from Slack
      </span>
      <SkeletonScope>
        {Array.from({ length: LOADING_ROWS }, (_, index) => (
          <List.Row key={index}>
            <List.Content>
              <List.Title>#loading-channel</List.Title>
              <List.Description>History not imported</List.Description>
            </List.Content>
          </List.Row>
        ))}
      </SkeletonScope>
    </>
  );
}

export function ChannelImportList({
  joining,
  loading,
  mode,
  onJoin,
  onToggle,
  rows,
}: {
  readonly joining: ConversationId | null;
  readonly loading: boolean;
  readonly mode: ImportMode;
  readonly onJoin: (row: ChannelRow) => void;
  readonly onToggle: (row: ChannelRow, enabled: boolean) => void;
  readonly rows: readonly ChannelRow[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChannelFilter>("all");
  const followsMode = (row: ChannelRow) => mode === "all" && row.joined;
  const isOn = (row: ChannelRow) => followsMode(row) || row.enabled;
  const shown = rows.filter((row) =>
    channelMatches(row, isOn(row), filter, query)
  );
  const on = rows.filter(isOn).length;
  return (
    <SettingsFrame.Card
      title="Channels"
      trailing={loading ? "Loading from Slack…" : `${on} of ${rows.length} on`}
    >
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
            label={(value) => CHANNEL_FILTER_LABELS[value]}
            name="Show"
            onChange={setFilter}
            options={CHANNEL_FILTERS}
            value={filter}
          />
        </SettingsLane>
      </List.Row>
      {shown.map((row) => (
        <List.Row key={row.conversationId}>
          <List.Content>
            <List.Title>{row.title}</List.Title>
            <List.Description>
              {channelDescription(row, isOn(row))}
            </List.Description>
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
      {loading && rows.length === 0 ? <LoadingRows /> : null}
      {shown.length === 0 && !(loading && rows.length === 0) ? (
        <List.Row>
          <List.Content>
            <List.Description>
              {emptyChannelsMessage(rows.length, query, filter)}
            </List.Description>
          </List.Content>
        </List.Row>
      ) : null}
    </SettingsFrame.Card>
  );
}
