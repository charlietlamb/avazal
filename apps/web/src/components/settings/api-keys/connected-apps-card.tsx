import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { ConnectedAppRow } from "@/components/settings/api-keys/connected-app-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { useAgentApps } from "@/settings/api-keys/use-agent-apps";

export function ConnectedAppsCard() {
  const { disconnect, query } = useAgentApps();
  return (
    <SettingsQueryState noun="connected apps" query={query}>
      {(apps) => (
        <SettingsCard
          title="Connected apps"
          trailing={apps.length === 0 ? undefined : `${apps.length}`}
        >
          {apps.length === 0 ? (
            <List.Empty variant="inline">
              <EmptyState.Title>No connected apps</EmptyState.Title>
              <EmptyState.Description>
                Add Avazal's MCP URL to Claude, ChatGPT or Cursor and sign in to
                connect without a key.
              </EmptyState.Description>
            </List.Empty>
          ) : (
            apps.map((app) => (
              <ConnectedAppRow
                app={app}
                key={app.id}
                onDisconnect={() => disconnect(app.id)}
              />
            ))
          )}
        </SettingsCard>
      )}
    </SettingsQueryState>
  );
}
