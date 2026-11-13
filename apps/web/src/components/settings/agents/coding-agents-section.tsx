import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { credentialLabel } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { useRemoveCredential } from "@/agents/use-credential-actions";
import { ConnectCredentialDialog } from "@/components/settings/agents/connect-credential-dialog";
import { CredentialRow } from "@/components/settings/agents/credential-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";

export function CodingAgentsSection() {
  const credentials = useQuery(credentialsQuery());
  const remove = useRemoveCredential();
  const [connecting, setConnecting] = useState(false);
  const [removing, setRemoving] = useState<CredentialView | null>(null);
  return (
    <>
      <SettingsQueryState noun="coding agents" query={credentials}>
        {(list) => (
          <SettingsCard
            title="Coding agents"
            trailing={
              <Button
                onClick={() => setConnecting(true)}
                size="mail"
                variant="line"
              >
                Connect
              </Button>
            }
          >
            {list.length === 0 ? (
              <List.Empty variant="inline">
                <EmptyState.Title>No coding agents yet</EmptyState.Title>
                <EmptyState.Description>
                  Connect Devin, Capy or Claude to start runs from Avazal and
                  Slack.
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
    </>
  );
}
