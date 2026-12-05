import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { revealSecret } from "@/features/sources/revealed-secret";
import { createSourceMutation, sourceKeys } from "@/queries/source-queries";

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
  });
}
