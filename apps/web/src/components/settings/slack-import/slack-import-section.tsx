import type { ImportMode } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsNotice } from "@/components/settings/layout/settings-notice";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { ChannelImportList } from "@/components/settings/slack-import/channel-import-list";
import { useSlackImportActions } from "@/settings/slack-import/use-slack-import-actions";
import { useSlackImportData } from "@/settings/slack-import/use-slack-import-data";

const MODE_LABELS: Record<ImportMode, string> = {
  all: "All channels",
  selected: "Only channels I pick",
};

export function SlackImportSection({
  onWorkspaceChange,
  requestedWorkspace,
}: {
  readonly onWorkspaceChange: (workspace: ChatWorkspaceId) => void;
  readonly requestedWorkspace: ChatWorkspaceId | undefined;
}) {
  const slackImport = useSlackImportData(requestedWorkspace);
  const actions = useSlackImportActions(slackImport.workspaceId);
  const { settings, slack, workspaceId } = slackImport;
  const selection = workspaceId ?? requestedWorkspace;
  const names = Object.fromEntries(
    slack.map((connection) => [
      connection.workspace.id,
      connection.workspace.name,
    ])
  );
  const body = () => {
    if (slackImport.organization.data !== undefined && !slackImport.manager) {
      return <SettingsNotice title="Admins only" />;
    }
    if (workspaceId === null) {
      return (
        <SettingsQueryState
          noun="Slack workspaces"
          query={slackImport.workspaces}
        >
          {() => (
            <SettingsNotice
              title={
                requestedWorkspace === undefined
                  ? "No Slack workspace"
                  : "Slack workspace not available"
              }
            />
          )}
        </SettingsQueryState>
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
            <SettingsFrame.Card title="History">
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
                    onChange={actions.setMode}
                    options={["selected", "all"] as const}
                    value={data.mode}
                  />
                </SettingsLane>
              </List.Row>
            </SettingsFrame.Card>
            <ChannelImportList
              joining={actions.joining ?? null}
              loading={slackImport.syncing}
              mode={data.mode}
              onJoin={(row) => actions.join(row.conversationId)}
              onToggle={(row, enabled) =>
                actions.setChannel({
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
        slackImport.manager &&
        selection !== undefined &&
        (slack.length > 1 || (workspaceId === null && slack.length > 0)) ? (
          <OptionSelect<ChatWorkspaceId>
            label={(value) => names[value] ?? "Select workspace"}
            name="Slack workspace"
            onChange={onWorkspaceChange}
            options={slack.map((connection) => connection.workspace.id)}
            value={selection}
          />
        ) : null
      }
      section="slack-import"
    >
      {body()}
    </SettingsSection>
  );
}
