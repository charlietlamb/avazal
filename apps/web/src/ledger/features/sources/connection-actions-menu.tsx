import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import {
  ConnectionMenu,
  type Disconnect,
} from "@/ledger/features/sources/connection-menu";
import { ConnectionMenuItems } from "@/ledger/features/sources/connection-menu-items";
import type { Editing } from "@/ledger/features/sources/target-tabs";
import { TargetsDialog } from "@/ledger/features/sources/targets-dialog";
import type { ConnectionActionsState } from "@/ledger/features/sources/use-connection-actions";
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
  "This stops recording channels nobody connected is in and stops trigger DMs. Past events stay.";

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

export function ConnectionActionsMenu({
  children,
  actions,
  source,
}: {
  readonly actions: ConnectionActionsState;
  readonly children?: ReactNode;
  readonly source: ConnectionSource;
}) {
  const [editing, setEditing] = useState<Editing>();
  const queryClient = useQueryClient();
  const disconnect = useMutation({
    ...disconnectSourceMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  const disconnects = disconnectsOf(source, actions, (organization) =>
    disconnect.mutateAsync({
      id: source.id,
      ...(organization ? { organization: true } : {}),
    })
  );
  return (
    <>
      <ConnectionMenu disconnects={disconnects} name={source.name}>
        {children}
        <ConnectionMenuItems
          active={actions.active}
          onEdit={setEditing}
          onReverify={actions.reverify}
          opening={actions.opening}
          organization={actions.organization}
          source={source}
        />
      </ConnectionMenu>
      {source.kind === "slack" ? (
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
