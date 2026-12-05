import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import {
  reconnectSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function ReconnectButton({ sourceId }: { readonly sourceId: string }) {
  const queryClient = useQueryClient();
  const reconnect = useMutation({
    ...reconnectSourceMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  return (
    <Button
      className="rounded-md"
      disabled={reconnect.isPending}
      onClick={() => reconnect.mutate(sourceId)}
      variant="outline"
    >
      Reconnect
    </Button>
  );
}
