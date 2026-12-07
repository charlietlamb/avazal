import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isConnection, type Source } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { ConnectionActions } from "@/ledger/features/sources/connection-actions";
import { SourceMenu } from "@/ledger/features/sources/source-menu";
import {
  enableSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function SourceConnectionActions({
  source,
}: {
  readonly source: Source;
}) {
  const queryClient = useQueryClient();
  const enable = useMutation({
    ...enableSourceMutation(true),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
    onError: () =>
      toast.error({
        id: "source-reconnect",
        title: "Couldn’t reconnect. Try again.",
      }),
  });
  if (isConnection(source)) {
    return <ConnectionActions source={source} />;
  }
  return (
    <>
      {source.status === "disconnected" ? (
        <Button
          className="rounded-md"
          disabled={enable.isPending}
          onClick={() => enable.mutate(source.id)}
          variant="outline"
        >
          Reconnect
        </Button>
      ) : null}
      <SourceMenu source={source} />
    </>
  );
}
