import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  isActiveLinear,
  type LinearConnection,
} from "@/ledger/api/contract/linear";
import { ConnectionMenu } from "@/ledger/features/sources/connection-menu";
import { useLinearSetup } from "@/ledger/features/sources/use-linear-setup";
import {
  disconnectLinearMutation,
  linearStatusOptions,
} from "@/ledger/queries/linear-queries";

export function LinearConnectionMenu({
  connection,
}: {
  readonly connection: LinearConnection;
}) {
  const { manager } = useLinearSetup();
  const queryClient = useQueryClient();
  const disconnect = useMutation({
    ...disconnectLinearMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: linearStatusOptions().queryKey,
      }),
  });
  return manager && isActiveLinear(connection) ? (
    <ConnectionMenu
      consequence="This won’t remove the app in Linear or delete past events."
      name={connection.name}
      onDisconnect={() => disconnect.mutateAsync(connection.organizationId)}
    />
  ) : null;
}
