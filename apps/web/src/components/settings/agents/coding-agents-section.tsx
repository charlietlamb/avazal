import { accessKindOf } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { credentialLabel } from "@/agents/agent-labels";
import { credentialsQuery, devicesQuery } from "@/agents/agents-queries";
import {
  type ConnectState,
  connectStart,
  stateOfSearch,
} from "@/agents/connect-step";
import { useRemoveCredential } from "@/agents/use-credential-actions";
import { ConnectAgentDialog } from "@/components/settings/agents/connect/connect-agent-dialog";
import { ConnectionGroups } from "@/components/settings/agents/connection-groups";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";

function ConnectButton({ onClick }: { readonly onClick: () => void }) {
  return (
    <Button className="gap-1.5" onClick={onClick} size="mail" variant="brand">
      <PlusIcon className="size-3" />
      Connect an agent
    </Button>
  );
}

export function CodingAgentsSection() {
  const credentials = useQuery(credentialsQuery());
  const devices = useQuery(devicesQuery()).data ?? [];
  const remove = useRemoveCredential();
  const search = useSearch({ from: "/_authed/settings/coding-agents" });
  const navigate = useNavigate();
  const [connect, setConnect] = useState<ConnectState | null>(() =>
    stateOfSearch(search)
  );
  const [removing, setRemoving] = useState<Connection | null>(null);
  const open = () => setConnect(connectStart());
  const close = () => {
    setConnect(null);
    navigate({ to: ".", search: {}, replace: true }).catch(() => undefined);
  };
  const empty = credentials.data?.length === 0 && devices.length === 0;
  return (
    <SettingsSection
      actions={empty ? null : <ConnectButton onClick={open} />}
      description="Hand tasks off from Avazal and Slack to the agents you use."
      section="coding-agents"
    >
      <SettingsQueryState noun="coding agents" query={credentials}>
        {(list) =>
          empty ? (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-raised px-4 py-3">
              <p className="min-w-0 flex-1 text-ink-muted text-label leading-5">
                No agents connected yet.
              </p>
              <ConnectButton onClick={open} />
            </div>
          ) : (
            <ConnectionGroups
              devices={devices}
              list={list}
              onReconnect={({ access, harness }) =>
                setConnect(connectStart(harness, accessKindOf(access)))
              }
              onRemove={setRemoving}
            />
          )
        }
      </SettingsQueryState>
      <ConnectAgentDialog
        onClose={close}
        onState={setConnect}
        state={connect}
      />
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
