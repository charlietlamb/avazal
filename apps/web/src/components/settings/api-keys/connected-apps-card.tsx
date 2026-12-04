import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { ConnectedAppRow } from "@/components/settings/api-keys/connected-app-row";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { useAgentApps } from "@/settings/api-keys/use-agent-apps";

export function ConnectedAppsCard() {
  const { disconnect, query } = useAgentApps();
  return (
    <SettingsQueryState noun="connected apps" query={query}>
      {(apps) => (
        <SettingsFrame.Card
          title="Connected apps"
          trailing={apps.length === 0 ? undefined : `${apps.length}`}
        >
          {apps.length === 0 ? (
            <List.Empty variant="inline">
              <EmptyState.Title>No connected apps</EmptyState.Title>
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
        </SettingsFrame.Card>
      )}
    </SettingsQueryState>
  );
}
