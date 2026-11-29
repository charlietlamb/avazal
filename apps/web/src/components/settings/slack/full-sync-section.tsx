import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { List } from "@avazal/ui/components/list/list";
import { useMutation, useQuery } from "@tanstack/react-query";
import { signInToSlack, turnOffFullSync } from "@/chat/connect/slack-sign-in";
import { useSlackSession } from "@/chat/connect/use-slack-session";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsNotice } from "@/components/settings/layout/settings-notice";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { HomeChannelRow } from "@/components/settings/slack/home-channel-row";
import { ResetSidebarRow } from "@/components/settings/slack/reset-sidebar-row";
import { SlackReactions } from "@/components/settings/slack/slack-reactions";
import { desktop } from "@/lib/desktop/desktop";
import { fullSyncRowView } from "@/settings/slack-import/full-sync-row";

const ACTION_LABEL = {
  turn_on: "Turn on",
  turn_off: "Turn off",
  switch: "Switch account",
} as const;

function FullSyncRow({
  connection,
}: {
  readonly connection: WorkspaceConnection;
}) {
  const session = useSlackSession(connection.workspace.id);
  const view = fullSyncRowView(session);
  const run = useMutation({
    mutationFn: () =>
      (view.action === "turn_off"
        ? turnOffFullSync(connection)
        : signInToSlack(connection, view.action === "switch")
      ).catch((error: unknown) =>
        console.error("Slack Full sync failed", error)
      ),
  });
  return (
    <List.Row>
      <List.Content>
        <List.Title>Full sync</List.Title>
        <List.Description>{view.description}</List.Description>
      </List.Content>
      <SettingsLane kind="status">
        <Badge variant="status">
          <Badge.Dot tone={view.status.tone} />
          {view.status.label}
        </Badge>
      </SettingsLane>
      <SettingsLane kind="action">
        {view.action === null ? null : (
          <Button
            aria-busy={run.isPending}
            disabled={run.isPending}
            onClick={() => run.mutate()}
            size="mail"
            variant={view.action === "turn_off" ? "line" : "brand"}
          >
            {run.isPending ? <RingSpinner size={12} strokeWidth={2} /> : null}
            {ACTION_LABEL[view.action]}
          </Button>
        )}
      </SettingsLane>
    </List.Row>
  );
}

export function FullSyncSection() {
  const workspaces = useQuery(workspacesQuery);
  const body = () => {
    if (desktop === null) {
      return (
        <SettingsNotice
          description="Full sync runs in the Avazal desktop app, where you sign in to Slack once."
          title="Open the desktop app"
        />
      );
    }
    return (
      <SettingsQueryState
        noun="your Slack workspaces"
        query={{
          data: workspaces.data?.filter(
            (connection) => connection.workspace.provider === "slack"
          ),
          error: workspaces.error,
          refetch: workspaces.refetch,
        }}
      >
        {(slack) =>
          slack.length === 0 ? (
            <SettingsNotice
              description="Connect Slack from the chat rail, then turn on Full sync here."
              title="No Slack workspace"
            />
          ) : (
            slack.map((connection) => (
              <SettingsCard
                key={connection.workspace.id}
                title={connection.workspace.name}
              >
                <FullSyncRow connection={connection} />
                <ResetSidebarRow connection={connection} />
              </SettingsCard>
            ))
          )
        }
      </SettingsQueryState>
    );
  };
  return (
    <SettingsSection
      description="Choose where Slack opens and what your reactions do. Full sync signs in to Slack on this computer to bring in your history; turning it off stops reading and keeps Slack connected."
      section="slack"
    >
      <SlackReactions />
      <SettingsCard>
        <HomeChannelRow />
      </SettingsCard>
      {body()}
    </SettingsSection>
  );
}
