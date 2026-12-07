import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { ConnectionMenu } from "@/ledger/features/sources/connection-menu";
import { ConnectionMenuItems } from "@/ledger/features/sources/connection-menu-items";
import {
  isActive,
  ownsConnection,
} from "@/ledger/features/sources/connection-state";
import { TargetsDialog } from "@/ledger/features/sources/targets-dialog";
import {
  useConnect,
  useConnectable,
} from "@/ledger/features/sources/use-connect";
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

export function ConnectionActions({
  source,
}: {
  readonly source: ConnectionSource;
}) {
  const [editing, setEditing] = useState(false);
  const queryClient = useQueryClient();
  const connect = useConnect();
  const connectable = useConnectable(source.kind);
  const disconnect = useMutation({
    ...disconnectSourceMutation(source.kind),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  if (!connectable) {
    return null;
  }
  const mine = ownsConnection(source);
  const active = isActive(source.status) && mine;
  const revoked = source.status === "revoked";
  const github = source.kind === "github" ? source.github : undefined;
  const opening = connect.isPending || connect.isSuccess;
  return (
    <>
      {active ? null : (
        <Button
          className="rounded-md"
          disabled={opening}
          onClick={() =>
            connect.mutate({
              kind: source.kind,
              ...((github && !revoked) || source.kind === "slack"
                ? { id: source.id }
                : {}),
            })
          }
          variant="outline"
        >
          {mine ? "Reconnect" : "Connect your Slack"}
        </Button>
      )}
      {revoked || !(active || github) ? null : (
        <ConnectionMenu
          consequence={CONSEQUENCE[source.kind]}
          name={source.name}
          onDisconnect={
            active ? () => disconnect.mutateAsync(source.id) : undefined
          }
        >
          <ConnectionMenuItems
            active={active}
            onEdit={() => setEditing(true)}
            onReverify={() => connect.mutate({ kind: "github", id: source.id })}
            opening={opening}
            source={source}
          />
        </ConnectionMenu>
      )}
      {source.kind === "slack" ? (
        <TargetsDialog
          confirmLabel="Save"
          onOpenChange={setEditing}
          open={editing}
          source={source}
        />
      ) : null}
    </>
  );
}
