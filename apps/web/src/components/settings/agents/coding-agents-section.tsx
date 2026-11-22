import { KEY_HARNESS_NAMES } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { credentialLabel } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { useRemoveCredential } from "@/agents/use-credential-actions";
import { ConnectCredentialDialog } from "@/components/settings/agents/connect-credential-dialog";
import { CredentialRow } from "@/components/settings/agents/credential-row";
import { LocalRunAccessCard } from "@/components/settings/agents/local-run-access-card";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";

export function CodingAgentsSection() {
  const credentials = useQuery(credentialsQuery());
  const remove = useRemoveCredential();
  const [connecting, setConnecting] = useState(false);
  const [removing, setRemoving] = useState<CredentialView | null>(null);
  return (
    <SettingsSection
      actions={
        <Button
          className="gap-1.5"
          onClick={() => setConnecting(true)}
          size="mail"
          variant="brand"
        >
          <PlusIcon className="size-3" />
          Connect agent
        </Button>
      }
      description={`Connect ${KEY_HARNESS_NAMES} with an API key to hand tasks off from Avazal and Slack.`}
      section="coding-agents"
    >
      <SettingsQueryState noun="coding agents" query={credentials}>
        {(list) => (
          <SettingsCard
            title="Connected"
            trailing={list.length === 0 ? undefined : `${list.length}`}
          >
            {list.length === 0 ? (
              <List.Empty variant="inline">
                <EmptyState.Title>No coding agents yet</EmptyState.Title>
                <EmptyState.Description>
                  Connect one to start your first run.
                </EmptyState.Description>
              </List.Empty>
            ) : (
              list.map((credential) => (
                <CredentialRow
                  credential={credential}
                  key={credential.id}
                  onRemove={() => setRemoving(credential)}
                />
              ))
            )}
          </SettingsCard>
        )}
      </SettingsQueryState>
      <LocalRunAccessCard />
      <ConnectCredentialDialog
        onClose={() => setConnecting(false)}
        open={connecting}
      />
      <ConfirmDialog
        confirmLabel="Remove"
        description="Runs already started keep going. New runs can't use this key."
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (removing !== null) {
            await remove(removing.id);
          }
        }}
        open={removing !== null}
        title={`Remove ${removing === null ? "key" : credentialLabel(removing)}?`}
        tone="destructive"
      />
    </SettingsSection>
  );
}
