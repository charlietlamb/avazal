import type { ImportMode } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { SearchField } from "@avazal/ui/components/search-field";
import { Switch } from "@avazal/ui/components/switch";
import { useState } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { type ChannelRow, useSlackImport } from "@/settings/use-slack-import";

const FILTERS = ["all", "on", "off", "external"] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_LABELS: Record<Filter, string> = {
  all: "All",
  on: "On",
  off: "Off",
  external: "External",
};

const MODE_LABELS: Record<ImportMode, string> = {
  all: "All channels",
  selected: "Only channels I pick",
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
  return row.external ? `External · ${history}` : history;
};

const matches = (row: ChannelRow, on: boolean, filter: Filter, query: string) =>
  row.title.toLowerCase().includes(query.trim().toLowerCase()) &&
  {
    all: true,
    on,
    off: !on,
    external: row.external,
  }[filter];

function ChannelList({
  mode,
  onToggle,
  rows,
}: {
  readonly mode: ImportMode;
  readonly onToggle: (row: ChannelRow, enabled: boolean) => void;
  readonly rows: readonly ChannelRow[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const isOn = (row: ChannelRow) => mode === "all" || row.enabled;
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
          <SettingsLane kind="control">
            <Switch
              aria-label={`Import ${row.title}`}
              checked={isOn(row)}
              disabled={mode === "all"}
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

function Notice({
  description,
  title,
}: {
  readonly description: string;
  readonly title: string;
}) {
  return (
    <EmptyState variant="boxed">
      <EmptyState.Content>
        <EmptyState.Title>{title}</EmptyState.Title>
        <EmptyState.Description>{description}</EmptyState.Description>
      </EmptyState.Content>
    </EmptyState>
  );
}

export function SlackImportSection() {
  const slackImport = useSlackImport();
  const { settings, slack, workspaceId } = slackImport;
  const names = Object.fromEntries(
    slack.map((connection) => [
      connection.workspace.id,
      connection.workspace.name,
    ])
  );
  const body = () => {
    if (slackImport.organization.data !== undefined && !slackImport.manager) {
      return (
        <Notice
          description="Only workspace owners and admins can change which channels are imported."
          title="Admins only"
        />
      );
    }
    if (workspaceId === null) {
      return (
        <Notice
          description="Connect Slack from the chat rail to choose which channels Avazal imports."
          title="No Slack workspace"
        />
      );
    }
    return (
      <SettingsQueryState
        noun="channel import settings"
        query={{
          data: slackImport.ready ? settings.data : undefined,
          error: settings.error,
          refetch: settings.refetch,
        }}
      >
        {(data) => (
          <>
            <SettingsCard title="History">
              <List.Row>
                <List.Content>
                  <List.Title>Import history from</List.Title>
                  <List.Description>
                    New messages arrive live in every channel either way.
                  </List.Description>
                </List.Content>
                <SettingsLane kind="control">
                  <OptionSelect
                    label={(value) => MODE_LABELS[value]}
                    name="Import history from"
                    onChange={slackImport.setMode}
                    options={["selected", "all"] as const}
                    value={data.mode}
                  />
                </SettingsLane>
              </List.Row>
            </SettingsCard>
            <ChannelList
              mode={data.mode}
              onToggle={(row, enabled) =>
                slackImport.setChannel({
                  conversationId: row.conversationId,
                  enabled,
                })
              }
              rows={slackImport.rows}
            />
          </>
        )}
      </SettingsQueryState>
    );
  };
  return (
    <SettingsSection
      actions={
        slack.length > 1 && workspaceId !== null ? (
          <OptionSelect<ChatWorkspaceId>
            label={(value) => names[value] ?? "Slack"}
            name="Slack workspace"
            onChange={slackImport.pickWorkspace}
            options={slack.map((connection) => connection.workspace.id)}
            value={workspaceId}
          />
        ) : null
      }
      description="Choose which Slack channels Avazal imports history from."
      section="slack-import"
    >
      {body()}
    </SettingsSection>
  );
}
