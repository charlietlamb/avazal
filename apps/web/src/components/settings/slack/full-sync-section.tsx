import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { Badge } from "@avazal/ui/components/badge";
import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { useMutation, useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/chat-queries";
import { signInToSlack, turnOffFullSync } from "@/chat/slack-sign-in";
import { useSlackSession } from "@/chat/use-slack-session";
import { RingSpinner } from "@/components/chat/ring-spinner";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { ResetSidebarRow } from "@/components/settings/slack/reset-sidebar-row";
import { desktop } from "@/lib/desktop";
import { fullSyncRowView } from "@/settings/full-sync-row";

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
      ).catch(() => undefined),
    retry: false,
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

export function FullSyncSection() {
  const workspaces = useQuery(workspacesQuery);
  const body = () => {
    if (desktop === null) {
      return (
        <Notice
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
            <Notice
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
      description="Full sync signs in to Slack on this computer to bring in your history. Turning it off stops reading and keeps Slack connected."
      section="slack"
    >
      {body()}
    </SettingsSection>
  );
}
