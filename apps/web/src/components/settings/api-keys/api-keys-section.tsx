import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { AgentDocsCard } from "@/components/settings/api-keys/agent-docs-card";
import { ApiKeyRow } from "@/components/settings/api-keys/api-key-row";
import { ConnectedAppsCard } from "@/components/settings/api-keys/connected-apps-card";
import { CreateKeyDialog } from "@/components/settings/api-keys/create-key-dialog";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { useAgentKeys } from "@/settings/api-keys/use-agent-keys";

export function ApiKeysSection() {
  const { query, revoke } = useAgentKeys();
  const [creating, setCreating] = useState(false);
  return (
    <SettingsSection
      actions={
        <Button
          className="gap-1.5"
          onClick={() => setCreating(true)}
          size="mail"
          variant="brand"
        >
          <PlusIcon className="size-3" />
          Create key
        </Button>
      }
      description="Let agents, scripts and MCP clients work in Avazal as you."
      section="api-keys"
    >
      <SettingsQueryState noun="API keys" query={query}>
        {(keys) => (
          <SettingsCard
            title="Your keys"
            trailing={keys.length === 0 ? undefined : `${keys.length}`}
          >
            {keys.length === 0 ? (
              <List.Empty variant="inline">
                <EmptyState.Title>No keys yet</EmptyState.Title>
                <EmptyState.Description>
                  Create one to connect Claude, Cursor or your own scripts.
                </EmptyState.Description>
              </List.Empty>
            ) : (
              keys.map((key) => (
                <ApiKeyRow
                  agentKey={key}
                  key={key.id}
                  onRevoke={() => revoke(key.id)}
                />
              ))
            )}
          </SettingsCard>
        )}
      </SettingsQueryState>
      <ConnectedAppsCard />
      <AgentDocsCard />
      <CreateKeyDialog onClose={() => setCreating(false)} open={creating} />
    </SettingsSection>
  );
}
