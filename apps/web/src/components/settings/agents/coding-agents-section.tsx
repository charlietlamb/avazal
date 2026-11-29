import type { Connection } from "@avazal/schema/agents/connections/connection";
import { AGENT_NAMES } from "@avazal/schema/agents/runs/routes";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { credentialLabel } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { type ConnectStep, stepOfSearch } from "@/agents/connect-step";
import { useRemoveCredential } from "@/agents/use-credential-actions";
import { ConnectAgentDialog } from "@/components/settings/agents/connect/connect-agent-dialog";
import { ConnectionGroups } from "@/components/settings/agents/connection-groups";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";

export function CodingAgentsSection() {
  const credentials = useQuery(credentialsQuery());
  const remove = useRemoveCredential();
  const search = useSearch({ from: "/_authed/settings/coding-agents" });
  const navigate = useNavigate();
  const [step, setStep] = useState<ConnectStep | null>(() =>
    stepOfSearch(search)
  );
  const [removing, setRemoving] = useState<Connection | null>(null);
  const close = () => {
    setStep(null);
    navigate({ to: ".", search: {}, replace: true }).catch(() => undefined);
  };
  return (
    <SettingsSection
      actions={
        <Button
          className="gap-1.5"
          onClick={() => setStep({ _tag: "Routes" })}
          size="mail"
          variant="brand"
        >
          <PlusIcon className="size-3" />
          Connect an agent
        </Button>
      }
      description={`Connect ${AGENT_NAMES} to hand tasks off from Avazal and Slack.`}
      section="coding-agents"
    >
      <SettingsQueryState noun="coding agents" query={credentials}>
        {(list) => (
          <ConnectionGroups
            list={list}
            onReconnect={({ id }) => setStep({ _tag: "Broken", id })}
            onRemove={setRemoving}
          />
        )}
      </SettingsQueryState>
      <ConnectAgentDialog onClose={close} onStep={setStep} step={step} />
      <ConfirmDialog
        confirmLabel="Remove"
        description="Runs already started keep going. New runs can't use it."
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (removing !== null) {
            await remove(removing.id);
          }
        }}
        open={removing !== null}
        title={`Remove ${removing === null ? "connection" : credentialLabel(removing)}?`}
        tone="destructive"
      />
    </SettingsSection>
  );
}
