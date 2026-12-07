import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isConnection, type Source } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { ConnectionRowActions } from "@/ledger/features/sources/connection-row-actions";
import { SourceMenu } from "@/ledger/features/sources/source-menu";
import {
  ROW_ACTION,
  ROW_MENU,
} from "@/ledger/features/sources/source-row-slots";
import {
  enableSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function SourceRowActions({ source }: { readonly source: Source }) {
  const queryClient = useQueryClient();
  const enable = useMutation({
    ...enableSourceMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
    onError: () =>
      toast.error({
        id: "source-reconnect",
        title: "Couldn’t reconnect. Try again.",
      }),
  });
  if (isConnection(source)) {
    return <ConnectionRowActions source={source} />;
  }
  return (
    <>
      {source.status === "disconnected" ? (
        <Button
          className={ROW_ACTION}
          disabled={enable.isPending}
          onClick={() => enable.mutate(source.id)}
          variant="outline"
        >
          <span className="truncate">Reconnect</span>
        </Button>
      ) : null}
      <div className={ROW_MENU}>
        <SourceMenu source={source} />
      </div>
    </>
  );
}
