import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import {
  ConnectionMenu,
  type Disconnect,
} from "@/ledger/features/sources/connection-menu";
import { ConnectionMenuItems } from "@/ledger/features/sources/connection-menu-items";
import {
  isActive,
  ownsConnection,
} from "@/ledger/features/sources/connection-state";
import {
  type Editing,
  TargetsDialog,
} from "@/ledger/features/sources/targets-dialog";
import {
  useConnect,
  useConnectable,
} from "@/ledger/features/sources/use-connect";
import { useManager } from "@/ledger/features/sources/use-manager";
import {
  disconnectSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

const CONSEQUENCE = {
  slack: "This stops recording channels only you are in. Past events stay.",
  github: "This won’t uninstall the app on GitHub or delete past events.",
  linear: "This won’t remove the app in Linear or delete past events.",
  gmail: "This stops recording your mail. Gmail stays connected in Workspace.",
} as const;

const ORGANIZATION_CONSEQUENCE =
  "This stops recording channels nobody connected is in. Past events stay.";

function disconnectsOf(
  source: ConnectionSource,
  { active, organization }: { active: boolean; organization: boolean },
  run: (organization: boolean) => Promise<unknown>
): readonly Disconnect[] {
  const slack = source.kind === "slack";
  const mine: Disconnect = {
    label: slack ? "Disconnect your Slack" : "Disconnect",
    title: slack ? "Disconnect your Slack?" : `Disconnect ${source.name}?`,
    consequence: CONSEQUENCE[source.kind],
    run: () => run(false),
  };
  const org: Disconnect = {
    label: "Disconnect organization",
    title: `Disconnect ${source.name} for the organization?`,
    consequence: ORGANIZATION_CONSEQUENCE,
    run: () => run(true),
  };
  return [...(active ? [mine] : []), ...(organization ? [org] : [])];
}

export function ConnectionActions({
  source,
}: {
  readonly source: ConnectionSource;
}) {
  const [editing, setEditing] = useState<Editing>();
  const queryClient = useQueryClient();
  const connect = useConnect();
  const connectable = useConnectable(source.kind);
  const manager = useManager();
  const disconnect = useMutation({
    ...disconnectSourceMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  if (!connectable) {
    return null;
  }
  const mine = ownsConnection(source);
  const active = isActive(source.status) && mine;
  const revoked = source.status === "revoked";
  const slack = source.kind === "slack" ? source.slack : undefined;
  const github = source.kind === "github" ? source.github : undefined;
  const admin = slack !== undefined && manager;
  const organization = admin && slack.organization;
  const opening = connect.isPending || connect.isSuccess;
  const known = slack !== undefined || (github !== undefined && !revoked);
  const connectAs = (asOrganization: boolean) =>
    connect.mutate({
      kind: source.kind,
      ...(known ? { id: source.id } : {}),
      ...(asOrganization ? { organization: true } : {}),
    });
  const disconnects = disconnectsOf(source, { active, organization }, (asOrg) =>
    disconnect.mutateAsync({
      id: source.id,
      ...(asOrg ? { organization: true } : {}),
    })
  );
  return (
    <>
      {active ? null : (
        <Button
          className="rounded-md"
          disabled={opening}
          onClick={() => connectAs(false)}
          variant="outline"
        >
          {mine ? "Reconnect" : "Connect your Slack"}
        </Button>
      )}
      {admin && !organization ? (
        <Button
          className="rounded-md"
          disabled={opening}
          onClick={() => connectAs(true)}
          variant="outline"
        >
          Connect for organization
        </Button>
      ) : null}
      {revoked || !(active || github || organization) ? null : (
        <ConnectionMenu disconnects={disconnects} name={source.name}>
          <ConnectionMenuItems
            active={active}
            onEdit={setEditing}
            onReverify={() => connect.mutate({ kind: "github", id: source.id })}
            opening={opening}
            organization={organization}
            source={source}
          />
        </ConnectionMenu>
      )}
      {slack ? (
        <TargetsDialog
          confirmLabel="Save"
          onOpenChange={(open) => open || setEditing(undefined)}
          open={editing !== undefined}
          organization={editing === "organization"}
          source={source}
        />
      ) : null}
    </>
  );
}
