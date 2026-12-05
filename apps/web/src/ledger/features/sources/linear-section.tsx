import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  isActiveLinear,
  type LinearConnection,
} from "@/ledger/api/contract/linear";
import { Button } from "@/ledger/components/controls/button";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import {
  disconnectLinearMutation,
  linearStatusOptions,
} from "@/ledger/queries/linear-queries";

const LINEAR_STATUS = {
  waiting: "Waiting for events",
  live: "Live",
  revoked: "Revoked in Linear",
  disconnected: "Disconnected",
} satisfies Record<LinearConnection["status"], string>;

function LinearWorkspace({
  connection,
  manager,
}: {
  readonly connection: LinearConnection;
  readonly manager: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const disconnect = useMutation({
    ...disconnectLinearMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: linearStatusOptions().queryKey,
      }),
  });

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-border-subtle border-t px-4 py-2.5">
      <div className="min-w-0 grow">
        <div className="break-all font-medium text-ink text-label/4.5">
          {connection.name}
        </div>
        <div className="text-ink-muted text-xs/4">
          {LINEAR_STATUS[connection.status]}
        </div>
      </div>
      {manager && isActiveLinear(connection) ? (
        <Button onClick={() => setConfirming(true)} variant="ghost">
          Disconnect
        </Button>
      ) : null}
      {confirming ? (
        <ConfirmDialog
          confirmLabel="Disconnect"
          description={`Avazal will stop receiving events from ${connection.name}. This won’t remove the app in Linear or delete past events.`}
          onClose={() => setConfirming(false)}
          onConfirm={() => disconnect.mutateAsync(connection.organizationId)}
          open
          title={`Disconnect ${connection.name}?`}
          tone="destructive"
        />
      ) : null}
    </li>
  );
}

export function LinearSection({
  connections,
  manager,
}: {
  readonly connections: readonly LinearConnection[];
  readonly manager: boolean;
}) {
  return connections.length ? (
    <section
      aria-labelledby="linear-title"
      className="mb-4 rounded-lg shadow-[inset_0_0_0_1px_var(--color-border)]"
    >
      <div className="flex items-center gap-2.5 px-4 py-3">
        <SourceTile kind="linear" size={32} />
        <h2 className="font-medium text-ink text-sm/5" id="linear-title">
          Linear
        </h2>
      </div>
      <ul>
        {connections.map((connection) => (
          <LinearWorkspace
            connection={connection}
            key={connection.organizationId}
            manager={manager}
          />
        ))}
      </ul>
    </section>
  ) : null;
}
