import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { Menu } from "@/ledger/components/menu/menu";
import { ConnectionMenu } from "@/ledger/features/sources/connection-menu";
import { isActive } from "@/ledger/features/sources/connection-state";
import { TargetsDialog } from "@/ledger/features/sources/targets-dialog";
import {
  useConnect,
  useConnectable,
} from "@/ledger/features/sources/use-connect";
import { isGithubUrl } from "@/ledger/lib/safe-url";
import {
  disconnectSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

const CONSEQUENCE = {
  slack: "This won’t remove the app in Slack or delete past events.",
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
  const active = isActive(source.status);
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
              ...(github && !revoked ? { id: source.id } : {}),
            })
          }
          variant="outline"
        >
          Reconnect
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
          {github && isGithubUrl(github.manageUrl) ? (
            <Menu.Item
              render={
                <a href={github.manageUrl} rel="noreferrer" target="_blank">
                  Manage on GitHub
                </a>
              }
            />
          ) : null}
          {github && active ? (
            <Menu.Item
              disabled={opening}
              onClick={() => connect.mutate({ kind: "github", id: source.id })}
            >
              Re-verify access
            </Menu.Item>
          ) : null}
          {source.kind === "slack" && active ? (
            <Menu.Item onClick={() => setEditing(true)}>
              Edit channels…
            </Menu.Item>
          ) : null}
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
