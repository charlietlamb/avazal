import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Source } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { leaveTo } from "@/ledger/features/sources/leave-to";
import { startSlack } from "@/ledger/queries/slack-queries";
import {
  reconnectSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

const failed = () =>
  toast.error({
    id: "source-reconnect",
    title: "Couldn’t reconnect. Try again.",
  });

export function ReconnectButton({ source }: { readonly source: Source }) {
  const queryClient = useQueryClient();
  const enable = useMutation({
    ...reconnectSourceMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
    onError: failed,
  });
  const reinstall = useMutation({
    mutationFn: startSlack,
    onSuccess: leaveTo,
    onError: failed,
  });
  return (
    <Button
      className="rounded-md"
      disabled={enable.isPending || reinstall.isPending || reinstall.isSuccess}
      onClick={() =>
        source.kind === "slack" ? reinstall.mutate() : enable.mutate(source.id)
      }
      variant="outline"
    >
      Reconnect
    </Button>
  );
}
