import type { ImportMode } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { List } from "@avazal/ui/components/list/list";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsCard } from "@/components/settings/layout/settings-card";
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

export function SlackImportSection() {
  const slackImport = useSlackImportData();
  const actions = useSlackImportActions(slackImport.workspaceId);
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
        <SettingsNotice
          description="Only workspace owners and admins can change which channels are imported."
          title="Admins only"
        />
      );
    }
    if (workspaceId === null) {
      return (
        <SettingsNotice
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
                    onChange={actions.setMode}
                    options={["selected", "all"] as const}
                    value={data.mode}
                  />
                </SettingsLane>
              </List.Row>
            </SettingsCard>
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
