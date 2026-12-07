import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { revealSecret } from "@/ledger/features/sources/revealed-secret";
import {
  createSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function useCreateSource() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    ...createSourceMutation(),
    onSuccess: async ({ secret, ...source }) => {
      revealSecret(queryClient, { id: source.id, secret });
      await queryClient.invalidateQueries({ queryKey: sourceKeys.list() });
      await navigate({
        to: "/sources/$sourceId",
        params: { sourceId: source.id },
      });
    },
    onError: () =>
      toast.error({
        id: "source-create",
        title: "Couldn’t add the source. Try again.",
      }),
  });
}
